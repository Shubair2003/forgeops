"use server";

import type { ActionResult } from "@/lib/action";
import { ASSESSMENT_MODES, CERT_STATUSES, DIFFICULTIES, QUESTION_CATEGORIES, QUESTION_TYPES, type AnswerResult } from "@/db/schema";
import { lines } from "@/lib/utils";
import * as certs from "@/server/services/certifications";
import * as interview from "@/server/services/interview";
import { attempt, bool, dateOf, fail, idOf, num, ok, oneOf, optionalId, str, urlOf } from "./helpers";

type State = ActionResult | null;

export async function startAttemptAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const category = str(fd, "category");
    const difficulty = str(fd, "difficulty");
    // The start form offers "adaptive" as its own choice; it is practice with the adaptive flag.
    const choice = str(fd, "modeChoice");
    if (choice) fd.set("mode", choice === "adaptive" ? "practice" : choice);
    const a = interview.startAttempt({
      mode: oneOf(fd, "mode", ASSESSMENT_MODES, "Mode"),
      category: category ? oneOf(fd, "category", QUESTION_CATEGORIES, "Category") : undefined,
      difficulty: difficulty ? oneOf(fd, "difficulty", DIFFICULTIES, "Difficulty") : undefined,
      count: num(fd, "count", "Number of questions") ?? 10,
      timeLimitMin: num(fd, "timeLimitMin", "Time limit") ?? undefined,
      skillId: optionalId(fd, "skillId") ?? undefined,
      certificationId: optionalId(fd, "certificationId") ?? undefined,
      adaptive: choice === "adaptive" || bool(fd, "adaptive"),
    });
    return ok(undefined, { redirectTo: `/interview/session/${a.id}` });
  });
}

/** Called directly by the session runner, so it returns a typed result instead of an ActionResult. */
export async function recordAnswerAction(attemptId: number, questionId: number, input: interview.AnswerInput): Promise<{ ok: true; result: AnswerResult; dueAt: string | null } | { ok: false; error: string }> {
  try {
    const r = interview.recordAnswer(attemptId, questionId, input);
    return { ok: true, ...r };
  } catch (e) {
    const f = fail(e);
    return { ok: false, error: f.ok ? "Unexpected error." : f.error };
  }
}

export async function finishAttemptAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const id = idOf(fd, "attemptId");
    const s = interview.finishAttempt(id);
    const note = s.skillDemoted && s.skillName ? ` “${s.skillName}” has moved to Needs revision.` : "";
    return ok(`Session finished: ${s.percent}%.${note}`, { redirectTo: `/interview/attempts/${id}` });
  });
}

export async function deleteAttemptAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    interview.deleteAttempt(idOf(fd, "attemptId"));
    return ok("Session deleted.", { redirectTo: "/interview" });
  });
}

function questionFrom(fd: FormData): interview.QuestionInput {
  const correct = num(fd, "correctOption", "Correct option");
  return {
    category: str(fd, "category") as interview.QuestionInput["category"],
    difficulty: str(fd, "difficulty") as interview.QuestionInput["difficulty"],
    type: oneOf(fd, "type", QUESTION_TYPES, "Type"),
    prompt: str(fd, "prompt"),
    options: lines(str(fd, "options")),
    correctIndex: correct == null ? null : correct - 1,
    modelAnswer: str(fd, "modelAnswer"),
    rubric: lines(str(fd, "rubric")),
    skillId: optionalId(fd, "skillId"),
  };
}

export async function createQuestionAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    interview.createQuestion(questionFrom(fd));
    return ok("Question added to the bank.");
  });
}

export async function updateQuestionAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    interview.updateQuestion(idOf(fd), questionFrom(fd));
    return ok("Question updated.");
  });
}

export async function deleteQuestionAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    interview.deleteQuestion(idOf(fd));
    return ok("Question deleted.");
  });
}

/* ------------------------------ certifications ----------------------------- */

export async function updateCertificationAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    certs.updateCertification(idOf(fd), {
      status: oneOf(fd, "status", CERT_STATUSES, "Status"),
      examDate: dateOf(fd, "examDate", "Exam date"),
      passedDate: dateOf(fd, "passedDate", "Pass date"),
      expiresDate: dateOf(fd, "expiresDate", "Expiry date"),
      score: num(fd, "score", "Score"),
      credentialUrl: urlOf(fd, "credentialUrl", "Credential link"),
      studyGuideUrl: urlOf(fd, "studyGuideUrl", "Study guide link"),
      notes: str(fd, "notes"),
    });
    return ok("Certification saved.");
  });
}

export async function addCertificationAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const c = certs.addCertification({ code: str(fd, "code"), name: str(fd, "name"), provider: str(fd, "provider") });
    return ok("Certification added. Define its domains next.", { redirectTo: `/certifications/${c.code.toLowerCase()}` });
  });
}

export async function addDomainAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    certs.addDomain(idOf(fd, "certificationId"), { name: str(fd, "name"), weightMin: num(fd, "weightMin", "Minimum weight"), weightMax: num(fd, "weightMax", "Maximum weight") });
    return ok("Domain added.");
  });
}

export async function deleteDomainAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    certs.deleteDomain(idOf(fd));
    return ok("Domain deleted.");
  });
}

export async function linkDomainSkillAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    certs.linkDomainSkill(idOf(fd, "domainId"), idOf(fd, "skillId"));
    return ok("Skill mapped to the domain.");
  });
}

export async function unlinkDomainSkillAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    certs.unlinkDomainSkill(idOf(fd, "domainId"), idOf(fd, "skillId"));
    return ok("Skill removed from the domain.");
  });
}
