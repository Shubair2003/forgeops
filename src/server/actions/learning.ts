"use server";

import type { ActionResult } from "@/lib/action";
import { SKILL_LEVELS, SKILL_STATUSES, WORK_STATUSES } from "@/db/schema";
import { SKILL_STATUS_LABEL } from "@/lib/labels";
import { lines } from "@/lib/utils";
import { startAttempt } from "@/server/services/interview";
import * as learning from "@/server/services/learning";
import { getProfile, updateProfile } from "@/server/services/profile";
import { attempt, bool, dateOf, idOf, num, ok, oneOf, optionalId, requiredStr, str } from "./helpers";

type State = ActionResult | null;

export async function setSkillStatusAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const status = oneOf(fd, "status", SKILL_STATUSES, "Status");
    learning.setSkillStatus(idOf(fd, "skillId"), status);
    return ok(`Status set to ${SKILL_STATUS_LABEL[status]}.`);
  });
}

export async function setCriterionAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const done = bool(fd, "done");
    const r = learning.setCriterion(idOf(fd), done, undefined);
    if (r.demoted) return ok("Criterion reopened. The skill has moved to Needs revision, because it no longer meets every criterion.");
    if (done && r.allDone) return ok("Every checklist item is ticked. See “What is needed to finish” for anything left.");
    return ok(done ? "Criterion met." : "Criterion reopened.");
  });
}

export async function addCriterionAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.addCriterion(idOf(fd, "skillId"), str(fd, "text"));
    return ok("Criterion added.");
  });
}

export async function deleteCriterionAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.deleteCriterion(idOf(fd));
    return ok("Criterion deleted.");
  });
}

export async function saveSkillNotesAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.updateSkillNotes(idOf(fd, "skillId"), String(fd.get("notes") ?? ""));
    return ok("Notes saved.");
  });
}

export async function setSelfRatingAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.setSelfRating(idOf(fd, "skillId"), num(fd, "rating", "Self-rating") ?? 0);
    return ok("Self-rating saved.");
  });
}

export async function reviewSkillAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const outcome = oneOf(fd, "outcome", ["solid", "shaky"] as const, "Outcome");
    const skill = learning.recordSkillReview(idOf(fd, "skillId"), outcome);
    return ok(outcome === "solid" ? `Revision recorded. Next review on ${skill.nextReviewAt}.` : "Marked as needs revision, with a follow-up in 7 days.");
  });
}

export async function addResourceAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.addResource(idOf(fd, "skillId"), { title: str(fd, "title"), url: str(fd, "url"), kind: str(fd, "kind") || "docs" });
    return ok("Resource added.");
  });
}

export async function setResourceAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const completed = bool(fd, "done");
    learning.setResourceCompleted(idOf(fd), completed);
    return ok(completed ? "Marked as read. This does not change the skill's status: competence comes from criteria, labs and the quiz." : "Marked as unread.");
  });
}

export async function deleteResourceAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.deleteResource(idOf(fd));
    return ok("Resource removed.");
  });
}

export async function addAssignmentAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.addAssignment(idOf(fd, "skillId"), { title: str(fd, "title"), description: str(fd, "description"), dueDate: dateOf(fd, "dueDate", "Due date") });
    return ok("Assignment added.");
  });
}

export async function updateAssignmentAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const status = oneOf(fd, "status", WORK_STATUSES, "Status");
    learning.updateAssignment(idOf(fd), { status, submission: str(fd, "submission") });
    return ok(status === "done" ? "Assignment completed." : "Assignment updated.");
  });
}

export async function deleteAssignmentAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.deleteAssignment(idOf(fd));
    return ok("Assignment deleted.");
  });
}

export async function createSkillAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const skill = learning.createSkill({
      categoryId: idOf(fd, "categoryId"),
      name: str(fd, "name"),
      level: oneOf(fd, "level", SKILL_LEVELS, "Level"),
      description: str(fd, "description"),
      objectives: lines(str(fd, "objectives")),
      criteria: lines(str(fd, "criteria")),
    });
    return ok("Skill added to the roadmap.", { redirectTo: `/learning/${skill.slug}` });
  });
}

export async function updateSkillAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.updateSkill(idOf(fd, "skillId"), { name: str(fd, "name"), level: str(fd, "level"), description: str(fd, "description"), objectives: lines(str(fd, "objectives")) });
    return ok("Skill updated.");
  });
}

export async function deleteSkillAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.deleteSkill(idOf(fd, "skillId"));
    return ok("Skill deleted.", { redirectTo: "/learning" });
  });
}

export async function addPrerequisiteAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.addPrerequisite(idOf(fd, "skillId"), idOf(fd, "prerequisiteId"));
    return ok("Prerequisite added.");
  });
}

export async function removePrerequisiteAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.removePrerequisite(idOf(fd, "skillId"), idOf(fd, "prerequisiteId"));
    return ok("Prerequisite removed.");
  });
}

export async function createCategoryAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    learning.createCategory({ roadmapId: idOf(fd, "roadmapId"), name: requiredStr(fd, "name", "Area name", 80), description: str(fd, "description") });
    return ok("Roadmap area added.");
  });
}

export async function createRoadmapAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const roadmap = learning.createRoadmap({ name: requiredStr(fd, "name", "Roadmap name", 80), description: str(fd, "description") });
    return ok("Roadmap created. Add areas and skills to it.", { redirectTo: `/learning?roadmap=${roadmap.id}` });
  });
}

export async function setFocusAreaAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const { id: _id, updatedAt: _u, ...current } = getProfile();
    void _id;
    void _u;
    updateProfile({ ...current, focusCategoryId: optionalId(fd, "categoryId") });
    return ok("Focus area updated. Your next step on the Home page will suggest skills from it first.");
  });
}

export async function startSkillQuizAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const a = startAttempt({ mode: "skill_quiz", skillId: idOf(fd, "skillId") });
    return ok(undefined, { redirectTo: `/interview/session/${a.id}` });
  });
}
