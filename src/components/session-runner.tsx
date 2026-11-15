"use client";

import { Check, ChevronLeft, ChevronRight, Clock, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Button, Callout, Card, CardBody, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import type { AnswerResult } from "@/db/schema";
import { cn, titleCase } from "@/lib/utils";
import { finishAttemptAction, recordAnswerAction } from "@/server/actions/interview";

export type RunnerQuestion = {
  id: number;
  categoryLabel: string;
  difficulty: string;
  type: "mcq" | "scenario" | "written" | "behavioural";
  prompt: string;
  options: string[] | null;
  /** Display order of option indexes, shuffled on the server so the correct answer is not always first. */
  order: number[];
  correctIndex: number | null;
  modelAnswer: string;
  rubric: string[];
};
type Saved = { result: AnswerResult; selectedIndex: number | null; answerText: string; rubricHits: number[] };

const RESULT_TONE = { correct: "ok", partial: "warn", wrong: "danger", skipped: "neutral" } as const;
const RESULT_LABEL = { correct: "Correct", partial: "Partly right", wrong: "Not yet", skipped: "Skipped" } as const;

function useCountdown(deadline: number | null) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (deadline == null) return;
    const tick = () => setLeft(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [deadline]);
  return left;
}

export function SessionRunner({ attemptId, mode, timeLimitSec, startedAt, questions, initial }: { attemptId: number; mode: string; timeLimitSec: number | null; startedAt: string; questions: RunnerQuestion[]; initial: Record<number, Saved> }) {
  const toast = useToast();
  const [saved, setSaved] = useState<Record<number, Saved>>(initial);
  const firstOpen = Math.max(0, questions.findIndex((q) => !initial[q.id]));
  const [index, setIndex] = useState(firstOpen === -1 ? 0 : firstOpen);
  const [selected, setSelected] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [hits, setHits] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [shownAt, setShownAt] = useState(() => Date.now());

  const deadline = useMemo(() => (timeLimitSec ? Date.parse(startedAt) + timeLimitSec * 1000 : null), [timeLimitSec, startedAt]);
  const left = useCountdown(deadline);
  const timeUp = left === 0;

  const q = questions[index];
  const done = saved[q.id];
  const answeredCount = Object.values(saved).filter((s) => s.result !== "skipped").length;

  function go(to: number) {
    setIndex(to);
    setSelected(null);
    setText("");
    setRevealed(false);
    setHits([]);
    setShownAt(Date.now());
  }

  async function submit(input: { selectedIndex?: number | null; answerText?: string; rubricHits?: number[]; skipped?: boolean }) {
    setBusy(true);
    const res = await recordAnswerAction(attemptId, q.id, { ...input, timeSec: Math.round((Date.now() - shownAt) / 1000) });
    setBusy(false);
    if (!res.ok) return toast.error(res.error);
    setSaved((s) => ({ ...s, [q.id]: { result: res.result, selectedIndex: input.selectedIndex ?? null, answerText: input.answerText ?? "", rubricHits: input.rubricHits ?? [] } }));
    if (input.skipped && index < questions.length - 1) go(index + 1);
  }

  return (
    <div className="mx-auto max-w-3xl" data-testid="session-runner">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1" aria-label="Question progress">
          {questions.map((x, i) => {
            const r = saved[x.id]?.result;
            return (
              <button
                key={x.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Question ${i + 1}${r ? `: ${RESULT_LABEL[r]}` : ""}`}
                aria-current={i === index}
                className={cn("num h-6 min-w-6 rounded px-1 text-[11px]", i === index ? "ring-1 ring-accent" : "", r === "correct" ? "bg-ok-soft text-ok" : r === "partial" ? "bg-warn-soft text-warn" : r === "wrong" ? "bg-danger-soft text-danger" : r === "skipped" ? "bg-surface-3 text-fg-faint" : "bg-surface-2 text-fg-muted")}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        {left != null ? (
          <Badge tone={left < 60 ? "danger" : "neutral"} className="text-[12px]">
            <Clock size={11} /> {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </Badge>
        ) : null}
      </div>

      {timeUp ? (
        <div className="mb-4">
          <Callout tone="warn" title="Time is up">
            Finish the session to see your results. Unanswered questions are recorded as skipped.
          </Callout>
        </div>
      ) : null}

      <Card>
        <CardBody className="pt-5">
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            <Badge tone="info">{q.categoryLabel}</Badge>
            <Badge>{titleCase(q.difficulty)}</Badge>
            <Badge>{q.type === "mcq" ? "Multiple choice" : titleCase(q.type)}</Badge>
            <span className="ml-auto text-[12px] text-fg-faint">
              {index + 1} of {questions.length}
            </span>
          </div>
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-fg" data-testid="prompt">
            {q.prompt}
          </p>

          {q.type === "mcq" ? (
            <div className="mt-4 space-y-2" role="radiogroup" aria-label="Answer options">
              {q.order.map((original) => {
                const chosen = done ? done.selectedIndex === original : selected === original;
                const correct = done && original === q.correctIndex;
                const wrong = done && chosen && original !== q.correctIndex;
                return (
                  <button
                    key={original}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    disabled={Boolean(done) || timeUp}
                    onClick={() => setSelected(original)}
                    data-option={original}
                    className={cn("flex w-full items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left text-[13.5px] transition-colors", correct ? "border-ok bg-ok-soft text-fg" : wrong ? "border-danger bg-danger-soft text-fg" : chosen ? "border-accent bg-accent-soft text-fg" : "border-border bg-surface-2 text-fg-muted hover:border-border-strong hover:text-fg")}
                  >
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-current text-[10px]">{correct ? <Check size={10} /> : wrong ? <X size={10} /> : chosen ? "●" : ""}</span>
                    <span>{q.options?.[original]}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-4">
              {done ? (
                <div className="rounded-lg bg-surface-2 p-3">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-fg-faint">Your answer</p>
                  <p className="whitespace-pre-wrap text-[13px] text-fg-muted">{done.answerText || "—"}</p>
                </div>
              ) : (
                <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} disabled={revealed || timeUp} placeholder="Say your answer out loud first, then type the key points here. You mark it against the rubric afterwards." aria-label="Your answer" />
              )}
            </div>
          )}

          {/* Model answer and marking */}
          {done || revealed ? (
            <div className="mt-4 space-y-3" data-testid="reveal">
              {done ? (
                <Badge tone={RESULT_TONE[done.result]} className="text-[12px]">
                  {RESULT_LABEL[done.result]}
                </Badge>
              ) : null}
              <div className="rounded-lg border border-border bg-bg p-3">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-fg-faint">Model answer</p>
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-fg-muted">{q.modelAnswer}</p>
              </div>
              {q.rubric.length ? (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-faint">{done ? "Rubric: points you covered" : "Mark yourself: tick each point your answer covered"}</p>
                  <ul className="space-y-1.5">
                    {q.rubric.map((point, i) => {
                      const checked = done ? done.rubricHits.includes(i) : hits.includes(i);
                      return (
                        <li key={i}>
                          <label className="flex items-start gap-2 text-[13px] text-fg">
                            <input type="checkbox" checked={checked} disabled={Boolean(done)} onChange={(e) => setHits((h) => (e.target.checked ? [...h, i] : h.filter((x) => x !== i)))} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" />
                            <span className={checked ? "" : "text-fg-muted"}>{point}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                  {!done ? <p className="mt-2 text-[12px] text-fg-faint">75% or more of the points counts as correct, 40% or more as partly right. Be strict: only tick what you actually said.</p> : null}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {!done && !timeUp ? (
              q.type === "mcq" ? (
                <Button variant="primary" disabled={selected == null || busy} onClick={() => submit({ selectedIndex: selected })}>
                  Check answer
                </Button>
              ) : !revealed ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    if (!text.trim()) return toast.error("Write your answer first. Reading the model answer before attempting teaches very little.");
                    setRevealed(true);
                  }}
                >
                  Reveal model answer
                </Button>
              ) : (
                <Button variant="primary" disabled={busy} onClick={() => submit({ answerText: text, rubricHits: hits })}>
                  Save marking
                </Button>
              )
            ) : null}
            {!done && !timeUp ? (
              <Button variant="ghost" disabled={busy} onClick={() => submit({ skipped: true })}>
                Skip
              </Button>
            ) : null}
            <span className="ml-auto flex gap-2">
              <Button disabled={index === 0} onClick={() => go(index - 1)} aria-label="Previous question">
                <ChevronLeft size={14} />
              </Button>
              <Button disabled={index === questions.length - 1} onClick={() => go(index + 1)}>
                Next <ChevronRight size={14} />
              </Button>
            </span>
          </div>
        </CardBody>
      </Card>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12.5px] text-fg-muted">
          {answeredCount} of {questions.length} answered{mode === "skill_quiz" || mode === "cert_practice" ? " · pass mark 80%" : ""}
        </p>
        <ActionForm action={finishAttemptAction} confirm={answeredCount < questions.length && !timeUp ? `${questions.length - answeredCount} questions are unanswered and will be recorded as skipped. Finish anyway?` : undefined}>
          <input type="hidden" name="attemptId" value={attemptId} />
          <Button type="submit" variant={answeredCount === questions.length || timeUp ? "primary" : "secondary"}>
            Finish session
          </Button>
        </ActionForm>
      </div>
    </div>
  );
}
