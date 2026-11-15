"use server";

import type { ActionResult } from "@/lib/action";
import { PROJECT_STATUSES, REQUIREMENT_SECTIONS, WORK_STATUSES } from "@/db/schema";
import { PROJECT_STATUS_LABEL } from "@/lib/labels";
import { lines } from "@/lib/utils";
import * as projects from "@/server/services/projects";
import { attempt, bool, dateOf, idOf, num, ok, oneOf, optionalId, str, urlOf } from "./helpers";

type State = ActionResult | null;

export async function updateProjectMetaAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const status = oneOf(fd, "status", PROJECT_STATUSES, "Status");
    projects.updateProjectMeta(idOf(fd, "projectId"), { status, repoUrl: urlOf(fd, "repoUrl", "Repository link"), liveUrl: urlOf(fd, "liveUrl", "Live link"), targetDate: dateOf(fd, "targetDate", "Target date") });
    return ok(`Project saved (${PROJECT_STATUS_LABEL[status]}).`);
  });
}

export async function updateProjectDocsAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    projects.updateProjectDocs(idOf(fd, "projectId"), { summary: str(fd, "summary"), architecture: String(fd.get("architecture") ?? ""), implementation: String(fd.get("implementation") ?? "") });
    return ok("Project documentation saved.");
  });
}

export async function createProjectAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const p = projects.createProject({ title: str(fd, "title"), summary: str(fd, "summary"), stack: lines(str(fd, "stack").replace(/,/g, "\n")) });
    return ok("Project created with a baseline checklist. Add requirements and milestones next.", { redirectTo: `/projects/${p.slug}` });
  });
}

export async function deleteProjectAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    projects.deleteProject(idOf(fd, "projectId"));
    return ok("Project deleted.", { redirectTo: "/projects" });
  });
}

export async function setRequirementAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const done = bool(fd, "done");
    const { state } = projects.setRequirementDone(idOf(fd), done);
    if (state === "claimed") return ok("Ticked, but it will not count toward the quality score until evidence is attached.");
    return ok(done ? "Requirement verified." : "Requirement reopened.");
  });
}

export async function addRequirementAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    projects.addRequirement(idOf(fd, "projectId"), { section: oneOf(fd, "section", REQUIREMENT_SECTIONS, "Section"), text: str(fd, "text"), weight: num(fd, "weight", "Weight") ?? 1, requiresEvidence: bool(fd, "requiresEvidence") });
    return ok("Checklist row added.");
  });
}

export async function deleteRequirementAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    projects.deleteRequirement(idOf(fd));
    return ok("Checklist row deleted.");
  });
}

export async function setMilestoneStatusAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const status = oneOf(fd, "status", WORK_STATUSES, "Status");
    projects.setMilestoneStatus(idOf(fd), status);
    return ok(status === "done" ? "Milestone done." : "Milestone updated.");
  });
}

export async function setMilestoneDueAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    projects.setMilestoneDue(idOf(fd), dateOf(fd, "dueDate", "Due date"));
    return ok("Due date saved.");
  });
}

export async function addMilestoneAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    projects.addMilestone(idOf(fd, "projectId"), { title: str(fd, "title"), description: str(fd, "description"), dueDate: dateOf(fd, "dueDate", "Due date") });
    return ok("Milestone added.");
  });
}

export async function deleteMilestoneAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    projects.deleteMilestone(idOf(fd));
    return ok("Milestone deleted.");
  });
}

export async function setTaskStatusAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const status = oneOf(fd, "status", WORK_STATUSES, "Status");
    projects.setTaskStatus(idOf(fd), status);
    return ok(status === "done" ? "Task done." : status === "in_progress" ? "Task started." : "Task reopened.");
  });
}

export async function createTaskAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    projects.createTask({
      projectId: optionalId(fd, "projectId"),
      milestoneId: optionalId(fd, "milestoneId"),
      title: str(fd, "title"),
      details: str(fd, "details"),
      priority: num(fd, "priority", "Priority") ?? 2,
      dueDate: dateOf(fd, "dueDate", "Due date"),
      dependsOn: fd.getAll("dependsOn").map(Number).filter((n) => Number.isInteger(n) && n > 0),
    });
    return ok("Task added.");
  });
}

export async function setTaskDueAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    projects.setTaskDue(idOf(fd), dateOf(fd, "dueDate", "Due date"));
    return ok("Due date saved.");
  });
}

export async function deleteTaskAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    projects.deleteTask(idOf(fd));
    return ok("Task deleted.");
  });
}

export async function addTaskDependencyAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    projects.addTaskDependency(idOf(fd, "taskId"), idOf(fd, "dependsOnTaskId"));
    return ok("Dependency added.");
  });
}

export async function removeTaskDependencyAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    projects.removeTaskDependency(idOf(fd, "taskId"), idOf(fd, "dependsOnTaskId"));
    return ok("Dependency removed.");
  });
}
