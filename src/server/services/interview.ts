import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DB } from "@/db/client";
import {
  ANSWER_RESULTS,
  assessmentAnswers,
  assessmentAttempts,
  ASSESSMENT_MODES,
  categories,
  certDomains,
  certDomainSkills,
  certifications,
  DIFFICULTIES,
  labAttempts,
  labSkills,
  labs,
  questionProgress,
  questions,
  QUESTION_CATEGORIES,
  QUESTION_TYPES,
  skills,
  weakAreas,
  type AnswerResult,
  type AssessmentMode,
  type QuestionCategory,
} from "@/db/schema";
import { nowIso, today } from "@/lib/dates";
import { AppError, notFound } from "@/lib/errors";
import { QUESTION_CATEGORY_LABEL } from "@/lib/labels";
import { credit, isMastered, nextSrs, resultFromRubric } from "@/lib/srs";
import { logActivity } from "./activity";
import { QUIZ_PASS_MARK } from "./learning";

export type Question = typeof questions.$inferSelect;
export type Progress = typeof questionProgress.$inferSelect;
export type Attempt = typeof assessmentAttempts.$inferSelect;
export type QuestionWithProgress = Question & { progress: Progress | null; skillName: string | null; skillSlug: string | null };

/** A category or skill is flagged weak below this accuracy... */
export const WEAK_BELOW = 0.6;
/** ...and cleared again at or above this. */
export const RESOLVED_AT = 0.75;
export const WEAK_MIN_CATEGORY_ANSWERS = 3;
export const WEAK_MIN_SKILL_ANSWERS = 2;

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* -------------------------------------------------------------------------- */
/* Question bank                                                              */
/* -------------------------------------------------------------------------- */

export type QuestionFilter = {
  category?: string;
  difficulty?: string;
  type?: string;
  q?: string;
  skillId?: number;
  state?: "new" | "due" | "weak" | "mastered" | "";
};

export function listQuestions(filter: QuestionFilter = {}, db: DB = getDb()): QuestionWithProgress[] {
  const rows = db
    .select({ question: questions, progress: questionProgress, skillName: skills.name, skillSlug: skills.slug })
    .from(questions)
    .leftJoin(questionProgress, eq(questionProgress.questionId, questions.id))
    .leftJoin(skills, eq(skills.id, questions.skillId))
    .orderBy(asc(questions.category), asc(questions.id))
    .all();
  const now = today();
  const needle = filter.q?.trim().toLowerCase();
  return rows
    .map((r) => ({ ...r.question, progress: r.progress, skillName: r.skillName, skillSlug: r.skillSlug }))
    .filter((q) => {
      if (filter.category && q.category !== filter.category) return false;
      if (filter.difficulty && q.difficulty !== filter.difficulty) return false;
      if (filter.type && q.type !== filter.type) return false;
      if (filter.skillId && q.skillId !== filter.skillId) return false;
      if (needle && !`${q.prompt} ${q.modelAnswer} ${q.tags.join(" ")}`.toLowerCase().includes(needle)) return false;
      if (filter.state === "new" && q.progress) return false;
      if (filter.state === "due" && !(q.progress && q.progress.dueAt <= now)) return false;
      if (filter.state === "weak" && !(q.progress && q.progress.lastResult !== "correct")) return false;
      if (filter.state === "mastered" && !(q.progress && isMastered(q.progress.streak))) return false;
      return true;
    });
}

export function getQuestion(id: number, db: DB = getDb()): Question | undefined {
  return db.select().from(questions).where(eq(questions.id, id)).get();
}

export const questionInput = z
  .object({
    category: z.enum(QUESTION_CATEGORIES, { error: "Choose a category." }),
    difficulty: z.enum(DIFFICULTIES, { error: "Choose a difficulty." }),
    type: z.enum(QUESTION_TYPES, { error: "Choose a question type." }),
    prompt: z.string().trim().min(10, "The question must be at least 10 characters.").max(2000),
    options: z.array(z.string().trim().min(1)).max(6),
    correctIndex: z.number().int().min(0).nullable(),
    modelAnswer: z.string().trim().min(10, "Write a model answer of at least 10 characters. A question without one cannot be marked.").max(6000),
    rubric: z.array(z.string().trim().min(1)).max(12),
    skillId: z.number().int().positive().nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.type === "mcq") {
      if (v.options.length < 2) ctx.addIssue({ code: "custom", message: "A multiple-choice question needs at least two options (one per line)." });
      if (v.correctIndex == null || v.correctIndex >= v.options.length) ctx.addIssue({ code: "custom", message: "Say which option is correct (1 for the first line)." });
    } else if (v.rubric.length < 2) {
      ctx.addIssue({ code: "custom", message: "Add at least two rubric points (one per line) so the answer can be marked against them." });
    }
  });
export type QuestionInput = z.infer<typeof questionInput>;

export function createQuestion(input: QuestionInput, db: DB = getDb()): Question {
  const data = questionInput.parse(input);
  const mcq = data.type === "mcq";
  return db
    .insert(questions)
    .values({
      category: data.category,
      difficulty: data.difficulty,
      type: data.type,
      prompt: data.prompt,
      options: mcq ? data.options : null,
      correctIndex: mcq ? data.correctIndex : null,
      modelAnswer: data.modelAnswer,
      rubric: mcq ? [] : data.rubric,
      skillId: data.skillId,
      isCustom: true,
      createdAt: nowIso(),
    })
    .returning()
    .get();
}

export function updateQuestion(id: number, input: QuestionInput, db: DB = getDb()): void {
  if (!getQuestion(id, db)) throw notFound("Question");
  const data = questionInput.parse(input);
  const mcq = data.type === "mcq";
  db.update(questions)
    .set({
      category: data.category,
      difficulty: data.difficulty,
      type: data.type,
      prompt: data.prompt,
      options: mcq ? data.options : null,
      correctIndex: mcq ? data.correctIndex : null,
      modelAnswer: data.modelAnswer,
      rubric: mcq ? [] : data.rubric,
      skillId: data.skillId,
    })
    .where(eq(questions.id, id))
    .run();
}

export function deleteQuestion(id: number, db: DB = getDb()): void {
  const q = getQuestion(id, db);
  if (!q) throw notFound("Question");
  if (!q.isCustom) throw new AppError("Starter questions cannot be deleted. You can edit them, or add your own.");
  db.delete(questions).where(eq(questions.id, id)).run();
}

/* -------------------------------------------------------------------------- */
/* Readiness and weak areas                                                   */
/* -------------------------------------------------------------------------- */

export type CategoryReadiness = {
  category: QuestionCategory;
  label: string;
  total: number;
  answered: number;
  correct: number;
  partial: number;
  wrong: number;
  due: number;
  mastered: number;
};

/**
 * Readiness is counted, not estimated: for each category, how many questions
 * were answered correctly the last time they were asked.
 */
export function interviewReadiness(db: DB = getDb()): { categories: CategoryReadiness[]; total: number; answered: number; correct: number; due: number; mastered: number } {
  const rows = listQuestions({}, db);
  const now = today();
  const cats = QUESTION_CATEGORIES.map((category): CategoryReadiness => {
    const qs = rows.filter((q) => q.category === category);
    const withProgress = qs.filter((q) => q.progress);
    return {
      category,
      label: QUESTION_CATEGORY_LABEL[category],
      total: qs.length,
      answered: withProgress.length,
      correct: withProgress.filter((q) => q.progress!.lastResult === "correct").length,
      partial: withProgress.filter((q) => q.progress!.lastResult === "partial").length,
      wrong: withProgress.filter((q) => q.progress!.lastResult === "wrong").length,
      due: withProgress.filter((q) => q.progress!.dueAt <= now).length,
      mastered: withProgress.filter((q) => isMastered(q.progress!.streak)).length,
    };
  }).filter((c) => c.total > 0);
  const sum = (k: keyof CategoryReadiness) => cats.reduce((n, c) => n + (c[k] as number), 0);
  return { categories: cats, total: sum("total"), answered: sum("answered"), correct: sum("correct"), due: sum("due"), mastered: sum("mastered") };
}

export function dueQuestionCount(db: DB = getDb()): number {
  const now = today();
  return db.select({ dueAt: questionProgress.dueAt }).from(questionProgress).all().filter((p) => p.dueAt <= now).length;
}

export function listWeakAreas(db: DB = getDb()) {
  return db
    .select({ weak: weakAreas, skillName: skills.name, skillSlug: skills.slug })
    .from(weakAreas)
    .leftJoin(skills, eq(skills.id, weakAreas.skillId))
    .where(eq(weakAreas.status, "open"))
    .orderBy(asc(weakAreas.accuracy))
    .all()
    .map((r) => ({ ...r.weak, skillName: r.skillName, skillSlug: r.skillSlug }));
}

/**
 * Rebuild the weak-area summary from the latest answer to every question and
 * from lab self-ratings. Called after every assessment and lab completion.
 */
export function recomputeWeakAreas(db: DB = getDb()): void {
  const now = nowIso();
  const rows = db
    .select({ category: questions.category, skillId: questions.skillId, lastResult: questionProgress.lastResult })
    .from(questionProgress)
    .innerJoin(questions, eq(questions.id, questionProgress.questionId))
    .all();

  type Finding = { scope: "category" | "skill"; category: string; skillId: number | null; accuracy: number; sampleSize: number; reason: string; weak: boolean; clear: boolean };
  const findings: Finding[] = [];

  const byCategory = new Map<string, AnswerResult[]>();
  const bySkill = new Map<number, AnswerResult[]>();
  for (const r of rows) {
    byCategory.set(r.category, [...(byCategory.get(r.category) ?? []), r.lastResult]);
    if (r.skillId) bySkill.set(r.skillId, [...(bySkill.get(r.skillId) ?? []), r.lastResult]);
  }
  const accuracyOf = (results: AnswerResult[]) => results.reduce((n, r) => n + credit(r), 0) / results.length;

  for (const [category, results] of byCategory) {
    const accuracy = accuracyOf(results);
    const enough = results.length >= WEAK_MIN_CATEGORY_ANSWERS;
    findings.push({
      scope: "category",
      category,
      skillId: null,
      accuracy,
      sampleSize: results.length,
      reason: `${Math.round(accuracy * 100)}% on the latest answer to ${results.length} ${QUESTION_CATEGORY_LABEL[category as QuestionCategory] ?? category} questions`,
      weak: enough && accuracy < WEAK_BELOW,
      clear: enough && accuracy >= RESOLVED_AT,
    });
  }

  // Latest completed lab attempt per skill: a low self-rating marks the skill weak.
  const labRatings = new Map<number, { rating: number; title: string }>();
  const attempts = db
    .select({ labId: labAttempts.labId, selfRating: labAttempts.selfRating, completedAt: labAttempts.completedAt, title: labs.title })
    .from(labAttempts)
    .innerJoin(labs, eq(labs.id, labAttempts.labId))
    .where(eq(labAttempts.status, "completed"))
    .orderBy(asc(labAttempts.completedAt))
    .all();
  const links = db.select().from(labSkills).all();
  for (const a of attempts) {
    if (a.selfRating == null) continue;
    for (const l of links) if (l.labId === a.labId) labRatings.set(l.skillId, { rating: a.selfRating, title: a.title });
  }

  const skillIds = new Set<number>([...bySkill.keys(), ...labRatings.keys()]);
  for (const skillId of skillIds) {
    const results = bySkill.get(skillId) ?? [];
    const lab = labRatings.get(skillId);
    const accuracy = results.length ? accuracyOf(results) : lab ? lab.rating / 5 : 1;
    const quizWeak = results.length >= WEAK_MIN_SKILL_ANSWERS && accuracy < WEAK_BELOW;
    const labWeak = Boolean(lab && lab.rating <= 2);
    const reasons: string[] = [];
    if (results.length) reasons.push(`${Math.round(accuracyOf(results) * 100)}% on the latest answer to ${results.length} linked ${results.length === 1 ? "question" : "questions"}`);
    if (lab) reasons.push(`rated ${lab.rating}/5 after “${lab.title}”`);
    const quizClear = results.length < WEAK_MIN_SKILL_ANSWERS || accuracy >= RESOLVED_AT;
    findings.push({ scope: "skill", category: "", skillId, accuracy, sampleSize: results.length, reason: reasons.join("; "), weak: quizWeak || labWeak, clear: quizClear && !labWeak });
  }

  db.transaction((tx) => {
    const existing = tx.select().from(weakAreas).all();
    for (const f of findings) {
      const row = existing.find((e) => e.scope === f.scope && e.category === f.category && e.skillId === f.skillId);
      if (f.weak) {
        if (row) tx.update(weakAreas).set({ accuracy: f.accuracy, sampleSize: f.sampleSize, reason: f.reason, status: "open", updatedAt: now }).where(eq(weakAreas.id, row.id)).run();
        else tx.insert(weakAreas).values({ scope: f.scope, category: f.category, skillId: f.skillId, accuracy: f.accuracy, sampleSize: f.sampleSize, reason: f.reason, status: "open", detectedAt: now, updatedAt: now }).run();
      } else if (row && row.status === "open") {
        // Between the two thresholds an open weak area stays open: it has not yet been shown to be fixed.
        tx.update(weakAreas)
          .set({ accuracy: f.accuracy, sampleSize: f.sampleSize, reason: f.reason, status: f.clear ? "resolved" : "open", updatedAt: now })
          .where(eq(weakAreas.id, row.id))
          .run();
      }
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Attempts                                                                   */
/* -------------------------------------------------------------------------- */

export const attemptInput = z.object({
  mode: z.enum(ASSESSMENT_MODES),
  category: z.enum(QUESTION_CATEGORIES).optional(),
  skillId: z.number().int().positive().optional(),
  certificationId: z.number().int().positive().optional(),
  count: z.number().int().min(1, "Choose at least one question.").max(40, "A session is limited to 40 questions.").default(10),
  timeLimitMin: z.number().int().min(1).max(180).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  /** Practice only: draw from skills in progress and open weak areas. */
  adaptive: z.boolean().optional(),
});
export type AttemptInput = z.input<typeof attemptInput>;

const TECHNICAL: QuestionCategory[] = ["linux", "networking", "azure", "aws", "git", "cicd", "terraform", "docker", "kubernetes", "aks", "security"];

/** Order a pool so unseen questions come first, then the weakest, then the most overdue. */
function prioritise(pool: QuestionWithProgress[]): QuestionWithProgress[] {
  const rank = (q: QuestionWithProgress) => (!q.progress ? 0 : q.progress.lastResult === "wrong" ? 1 : q.progress.lastResult === "partial" ? 2 : 3);
  return shuffle(pool).sort((a, b) => rank(a) - rank(b) || (a.progress?.dueAt ?? "").localeCompare(b.progress?.dueAt ?? ""));
}

export function startAttempt(input: AttemptInput, db: DB = getDb()): Attempt {
  const data = attemptInput.parse(input);
  const all = listQuestions({}, db);
  const now = today();
  let pool: QuestionWithProgress[] = [];
  let title = "";
  let timeLimitSec: number | null = data.timeLimitMin ? data.timeLimitMin * 60 : null;
  let picked: QuestionWithProgress[] = [];
  const byDifficulty = (q: QuestionWithProgress) => !data.difficulty || q.difficulty === data.difficulty;
  const catLabel = data.category ? QUESTION_CATEGORY_LABEL[data.category] : "";

  switch (data.mode) {
    case "review": {
      pool = all.filter((q) => q.progress && q.progress.dueAt <= now && (!data.category || q.category === data.category));
      picked = pool.sort((a, b) => a.progress!.dueAt.localeCompare(b.progress!.dueAt)).slice(0, data.count);
      title = "Due reviews";
      if (!picked.length) throw new AppError("No questions are due for review right now. Start a practice session instead.");
      break;
    }
    case "practice": {
      if (data.adaptive) {
        const active = new Set(
          db
            .select({ id: skills.id })
            .from(skills)
            .where(inArray(skills.status, ["learning", "practising", "assessment_pending", "needs_revision"]))
            .all()
            .map((s) => s.id),
        );
        const weak = listWeakAreas(db);
        const weakCats = new Set(weak.filter((w) => w.scope === "category").map((w) => w.category));
        const weakSkills = new Set(weak.filter((w) => w.scope === "skill").map((w) => w.skillId));
        pool = all.filter((q) => (q.skillId && (active.has(q.skillId) || weakSkills.has(q.skillId))) || weakCats.has(q.category));
        title = "Adaptive practice from your skill profile";
        if (!pool.length) {
          throw new AppError("Adaptive practice draws on skills you are currently learning or practising, and on weak areas. Nothing qualifies yet: set a skill to Learning, or practise a category first.");
        }
      } else {
        pool = all.filter((q) => (!data.category || q.category === data.category) && byDifficulty(q));
        title = data.category ? `${catLabel} practice` : "Mixed practice";
      }
      picked = prioritise(pool.filter(byDifficulty)).slice(0, data.count);
      break;
    }
    case "timed": {
      pool = all.filter((q) => (!data.category || q.category === data.category) && byDifficulty(q));
      picked = shuffle(pool).slice(0, data.count);
      timeLimitSec = timeLimitSec ?? picked.length * 90;
      title = data.category ? `Timed assessment: ${catLabel}` : "Timed assessment";
      break;
    }
    case "mock": {
      // Interview-shaped: a behavioural opener, open technical questions weighted to weak areas,
      // one troubleshooting scenario and one design question. No multiple choice.
      const open = all.filter((q) => q.type !== "mcq");
      const weakCats = new Set(listWeakAreas(db).filter((w) => w.scope === "category").map((w) => w.category));
      const behaviouralQs = shuffle(open.filter((q) => q.category === "behavioural")).slice(0, 2);
      const trouble = shuffle(open.filter((q) => q.category === "troubleshooting")).slice(0, 1);
      const design = shuffle(open.filter((q) => q.category === "system-design")).slice(0, 1);
      const technicalCount = Math.max(1, data.count - behaviouralQs.length - trouble.length - design.length);
      const technicalPool = open.filter((q) => TECHNICAL.includes(q.category) && (!data.category || q.category === data.category));
      const technical = shuffle(technicalPool)
        .sort((a, b) => Number(weakCats.has(b.category)) - Number(weakCats.has(a.category)))
        .slice(0, technicalCount);
      picked = [behaviouralQs[0], ...technical, ...trouble, ...design, behaviouralQs[1]].filter((q): q is QuestionWithProgress => Boolean(q)).slice(0, data.count);
      timeLimitSec = timeLimitSec ?? picked.length * 5 * 60;
      title = "Mock interview";
      break;
    }
    case "skill_quiz": {
      if (!data.skillId) throw new AppError("Choose a skill for the quiz.");
      const skill = db.select().from(skills).where(eq(skills.id, data.skillId)).get();
      if (!skill) throw notFound("Skill");
      pool = all.filter((q) => q.skillId === data.skillId);
      picked = shuffle(pool).slice(0, 12);
      title = `Skill quiz: ${skill.name}`;
      if (!picked.length) throw new AppError("No questions are linked to this skill yet. Link some in the question bank first.");
      break;
    }
    case "cert_practice": {
      if (!data.certificationId) throw new AppError("Choose a certification.");
      const cert = db.select().from(certifications).where(eq(certifications.id, data.certificationId)).get();
      if (!cert) throw notFound("Certification");
      const skillIds = new Set(
        db
          .select({ skillId: certDomainSkills.skillId })
          .from(certDomainSkills)
          .innerJoin(certDomains, eq(certDomains.id, certDomainSkills.domainId))
          .where(eq(certDomains.certificationId, cert.id))
          .all()
          .map((r) => r.skillId),
      );
      pool = all.filter((q) => q.skillId && skillIds.has(q.skillId));
      picked = prioritise(pool).slice(0, data.count);
      title = `${cert.code} practice`;
      if (!picked.length) throw new AppError(`No questions are linked to the skills mapped to ${cert.code} yet.`);
      break;
    }
  }

  if (!picked.length) throw new AppError("No questions match those choices. Widen the category or difficulty.");

  return db
    .insert(assessmentAttempts)
    .values({
      mode: data.mode,
      title,
      category: data.category ?? null,
      skillId: data.skillId ?? null,
      certificationId: data.certificationId ?? null,
      questionIds: picked.map((q) => q.id),
      timeLimitSec,
      startedAt: nowIso(),
    })
    .returning()
    .get();
}

export function getAttempt(id: number, db: DB = getDb()) {
  const attempt = db.select().from(assessmentAttempts).where(eq(assessmentAttempts.id, id)).get();
  if (!attempt) return null;
  const qs = attempt.questionIds.length ? db.select().from(questions).where(inArray(questions.id, attempt.questionIds)).all() : [];
  const byId = new Map(qs.map((q) => [q.id, q]));
  const ordered = attempt.questionIds.map((qid) => byId.get(qid)).filter((q): q is Question => Boolean(q));
  const answers = db.select().from(assessmentAnswers).where(eq(assessmentAnswers.attemptId, id)).all();
  return { attempt, questions: ordered, answers };
}

export function listAttempts(limit = 30, db: DB = getDb()): Attempt[] {
  return db.select().from(assessmentAttempts).orderBy(desc(assessmentAttempts.id)).limit(limit).all();
}

export const answerInput = z.object({
  selectedIndex: z.number().int().min(0).nullable().optional(),
  answerText: z.string().max(20_000).optional(),
  rubricHits: z.array(z.number().int().min(0)).optional(),
  skipped: z.boolean().optional(),
  timeSec: z.number().int().min(0).max(86_400).optional(),
});
export type AnswerInput = z.infer<typeof answerInput>;

/** Save one answer, work out its result on the server and reschedule the question. */
export function recordAnswer(attemptId: number, questionId: number, input: AnswerInput, db: DB = getDb()): { result: AnswerResult; dueAt: string | null } {
  const data = answerInput.parse(input);
  const attempt = db.select().from(assessmentAttempts).where(eq(assessmentAttempts.id, attemptId)).get();
  if (!attempt) throw notFound("Session");
  if (attempt.finishedAt) throw new AppError("This session has already been finished.");
  if (!attempt.questionIds.includes(questionId)) throw new AppError("That question is not part of this session.");
  const question = getQuestion(questionId, db);
  if (!question) throw notFound("Question");

  let result: AnswerResult;
  let rubricHits: number[] = [];
  if (data.skipped) {
    result = "skipped";
  } else if (question.type === "mcq") {
    if (data.selectedIndex == null) throw new AppError("Choose an option, or skip the question.");
    if (data.selectedIndex >= (question.options?.length ?? 0)) throw new AppError("That option does not exist.");
    result = data.selectedIndex === question.correctIndex ? "correct" : "wrong";
  } else {
    if (!data.answerText?.trim()) throw new AppError("Write your answer before marking it. Saying it out loud first, then typing the key points, works well.");
    rubricHits = [...new Set(data.rubricHits ?? [])].filter((i) => i < question.rubric.length);
    result = resultFromRubric(rubricHits.length, question.rubric.length);
  }

  const now = today();
  let dueAt: string | null = null;
  db.transaction((tx) => {
    const existing = tx
      .select()
      .from(assessmentAnswers)
      .where(and(eq(assessmentAnswers.attemptId, attemptId), eq(assessmentAnswers.questionId, questionId)))
      .get();
    const values = { selectedIndex: data.selectedIndex ?? null, answerText: data.answerText?.trim() ?? "", result, rubricHits, timeSec: data.timeSec ?? null };
    if (existing) tx.update(assessmentAnswers).set(values).where(eq(assessmentAnswers.id, existing.id)).run();
    else tx.insert(assessmentAnswers).values({ attemptId, questionId, ...values, createdAt: nowIso() }).run();

    // Reschedule once per attempt: re-marking the same answer must not advance the schedule twice.
    if (result !== "skipped" && (!existing || existing.result === "skipped")) {
      const prev = tx.select().from(questionProgress).where(eq(questionProgress.questionId, questionId)).get();
      const next = nextSrs(prev ?? null, result, now);
      dueAt = next.dueAt;
      const row = { reps: next.reps, lapses: next.lapses, streak: next.streak, intervalDays: next.intervalDays, dueAt: next.dueAt, lastResult: result, lastAnsweredAt: nowIso() };
      if (prev) tx.update(questionProgress).set(row).where(eq(questionProgress.questionId, questionId)).run();
      else tx.insert(questionProgress).values({ questionId, ...row }).run();
    } else if (result !== "skipped" && existing) {
      // Same attempt, corrected marking: keep the schedule but record the corrected result.
      tx.update(questionProgress).set({ lastResult: result }).where(eq(questionProgress.questionId, questionId)).run();
    }
  });
  return { result, dueAt };
}

export type AttemptSummary = { attempt: Attempt; answered: number; total: number; percent: number; skillDemoted: boolean; skillName: string | null };

export function finishAttempt(attemptId: number, db: DB = getDb()): AttemptSummary {
  const loaded = getAttempt(attemptId, db);
  if (!loaded) throw notFound("Session");
  const { attempt } = loaded;
  if (attempt.finishedAt) {
    const total = attempt.maxScore ?? attempt.questionIds.length;
    return { attempt, answered: loaded.answers.filter((a) => a.result !== "skipped").length, total, percent: total ? Math.round(((attempt.score ?? 0) / total) * 100) : 0, skillDemoted: false, skillName: null };
  }
  const answered = loaded.answers.filter((a) => a.result !== "skipped");
  if (answered.length === 0) throw new AppError("Answer at least one question before finishing, or leave the page to abandon the session.");

  const total = attempt.questionIds.length;
  const score = loaded.answers.reduce((n, a) => n + credit(a.result), 0);
  const ratio = total ? score / total : 0;
  const gated = attempt.mode === "skill_quiz" || attempt.mode === "cert_practice";
  const passed = gated ? ratio >= QUIZ_PASS_MARK : null;
  const finishedAt = nowIso();
  const durationSec = Math.max(0, Math.round((Date.parse(finishedAt) - Date.parse(attempt.startedAt)) / 1000));
  let skillDemoted = false;
  let skillName: string | null = null;

  db.transaction((tx) => {
    // Unanswered questions are recorded as skipped so the attempt shows what was left out.
    const have = new Set(loaded.answers.map((a) => a.questionId));
    for (const qid of attempt.questionIds) {
      if (!have.has(qid)) tx.insert(assessmentAnswers).values({ attemptId, questionId: qid, result: "skipped", createdAt: finishedAt }).run();
    }
    tx.update(assessmentAttempts).set({ finishedAt, durationSec, score, maxScore: total, passed }).where(eq(assessmentAttempts.id, attemptId)).run();

    if (attempt.skillId) {
      const skill = tx.select().from(skills).where(eq(skills.id, attempt.skillId)).get();
      if (skill) {
        skillName = skill.name;
        const patch: Partial<typeof skills.$inferInsert> = { lastPractisedAt: today() };
        // A failed quiz on a skill claimed as competent withdraws the claim.
        if (attempt.mode === "skill_quiz" && skill.status === "competent" && ratio < WEAK_BELOW) {
          patch.status = "needs_revision";
          patch.statusChangedAt = finishedAt;
          skillDemoted = true;
        }
        tx.update(skills).set(patch).where(eq(skills.id, skill.id)).run();
      }
    }
    logActivity(tx, {
      type: "assessment",
      summary: `${attempt.title}: ${Math.round(ratio * 100)}% (${answered.length} of ${total} answered)${passed === true ? ", passed" : passed === false ? ", not passed" : ""}`,
      skillId: attempt.skillId,
      category: attempt.category ?? "",
      refType: "attempt",
      refId: attemptId,
      minutes: Math.max(1, Math.round(durationSec / 60)),
    });
  });

  recomputeWeakAreas(db);
  const finished = db.select().from(assessmentAttempts).where(eq(assessmentAttempts.id, attemptId)).get()!;
  return { attempt: finished, answered: answered.length, total, percent: Math.round(ratio * 100), skillDemoted, skillName };
}

export function deleteAttempt(attemptId: number, db: DB = getDb()): void {
  db.delete(assessmentAttempts).where(eq(assessmentAttempts.id, attemptId)).run();
}

/** Categories that exist in the roadmap, for linking a question to a skill. */
export function skillOptionsByCategory(db: DB = getDb()) {
  return db
    .select({ id: skills.id, name: skills.name, category: categories.name })
    .from(skills)
    .innerJoin(categories, eq(categories.id, skills.categoryId))
    .orderBy(asc(categories.position), asc(skills.position))
    .all();
}

export { ANSWER_RESULTS };
export type { AssessmentMode };
