"use server";

import type { ActionResult } from "@/lib/action";
import { DIFFICULTIES, LAB_CATEGORIES } from "@/db/schema";
import { lines } from "@/lib/utils";
import { addEvidence, deleteEvidence } from "@/server/services/evidence";
import * as labs from "@/server/services/labs";
import { attempt, bool, idOf, num, ok, oneOf, optionalId, str } from "./helpers";

type State = ActionResult | null;

export async function startLabAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    labs.startAttempt(idOf(fd, "labId"), { acknowledgeCost: bool(fd, "acknowledgeCost") });
    return ok("Attempt started. Tick steps and validation checks as you go.");
  });
}

export async function setLabStepAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    labs.setStepDone(idOf(fd, "attemptId"), num(fd, "index", "Step") ?? -1, bool(fd, "done"));
    return ok();
  });
}

export async function setLabCheckAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    labs.setCheckDone(idOf(fd, "attemptId"), str(fd, "checkId"), bool(fd, "done"));
    return ok();
  });
}

export async function saveLabNotesAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    labs.saveAttemptNotes(idOf(fd, "attemptId"), String(fd.get("notes") ?? ""));
    return ok("Working notes saved.");
  });
}

export async function completeLabAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const effects = labs.completeAttempt(idOf(fd, "attemptId"), {
      reflection: str(fd, "reflection"),
      selfRating: num(fd, "selfRating", "Rating") as number,
      durationMinutes: num(fd, "durationMinutes", "Duration") as number,
    });
    const parts = ["Lab completed."];
    if (effects.skillsPractised.length) parts.push(`Practice logged for ${effects.skillsPractised.join(", ")}.`);
    if (effects.skillsPromoted.length) parts.push(`Now practising: ${effects.skillsPromoted.join(", ")}.`);
    if (effects.milestones.length) parts.push(`Evidence added to ${effects.milestones.map((m) => `${m.project} → ${m.milestone}`).join("; ")}.`);
    return ok(parts.join(" "));
  });
}

export async function abandonLabAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    labs.abandonAttempt(idOf(fd, "attemptId"));
    return ok("Attempt abandoned. It stays in the history; start again whenever you like.");
  });
}

export async function createLabAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const lab = labs.createLab({
      title: str(fd, "title"),
      category: oneOf(fd, "category", LAB_CATEGORIES, "Category"),
      difficulty: oneOf(fd, "difficulty", DIFFICULTIES, "Difficulty"),
      estMinutes: num(fd, "estMinutes", "Estimated duration") as number,
      summary: str(fd, "summary"),
      prerequisites: lines(str(fd, "prerequisites")),
      objectives: lines(str(fd, "objectives")),
      tools: lines(str(fd, "tools")),
      steps: labs.parseSteps(String(fd.get("steps") ?? "")),
      expectedResults: lines(str(fd, "expectedResults")),
      validation: lines(str(fd, "validation")),
      troubleshooting: labs.parseTroubleshooting(str(fd, "troubleshooting")),
      costNote: str(fd, "costNote"),
      skillIds: fd.getAll("skillIds").map(Number).filter((n) => Number.isInteger(n) && n > 0),
    });
    return ok("Lab created.", { redirectTo: `/labs/${lab.slug}` });
  });
}

export async function deleteLabAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    labs.deleteLab(idOf(fd, "labId"));
    return ok("Lab deleted.", { redirectTo: "/labs" });
  });
}

/* ------------------------------- evidence ---------------------------------- */

export async function addEvidenceAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    addEvidence({
      kind: oneOf(fd, "kind", ["link", "note"] as const, "Evidence type"),
      title: str(fd, "title"),
      url: str(fd, "url"),
      note: str(fd, "note"),
      labAttemptId: optionalId(fd, "labAttemptId"),
      projectId: optionalId(fd, "projectId"),
      milestoneId: optionalId(fd, "milestoneId"),
      requirementId: optionalId(fd, "requirementId"),
      skillId: optionalId(fd, "skillId"),
    });
    return ok("Evidence attached.");
  });
}

export async function deleteEvidenceAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    deleteEvidence(idOf(fd));
    return ok("Evidence removed.");
  });
}
