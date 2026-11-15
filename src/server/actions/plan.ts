"use server";

import type { ActionResult } from "@/lib/action";
import { today, weekStart } from "@/lib/dates";
import * as plan from "@/server/services/plan";
import { attempt, bool, dateOf, idOf, num, ok, str } from "./helpers";

type State = ActionResult | null;

export async function addPlanItemAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    plan.addPlanItem({
      date: dateOf(fd, "date", "Date") ?? today(),
      title: str(fd, "title"),
      kind: str(fd, "kind") || "custom",
      reason: str(fd, "reason"),
      href: str(fd, "href"),
      refKey: str(fd, "refKey"),
      minutes: num(fd, "minutes", "Minutes"),
      source: str(fd, "refKey") ? "generated" : "manual",
    });
    return ok("Added to the plan.");
  });
}

export async function setPlanItemAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    plan.setPlanItemDone(idOf(fd), bool(fd, "done"));
    return ok();
  });
}

export async function deletePlanItemAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    plan.deletePlanItem(idOf(fd));
    return ok("Removed from the plan.");
  });
}

export async function carryOverAction(): Promise<ActionResult> {
  return attempt(() => {
    const n = plan.carryOver();
    return ok(n ? `Carried over ${n} unfinished ${n === 1 ? "item" : "items"}.` : "Nothing unfinished to carry over.");
  });
}

export async function addWeeklyObjectiveAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    plan.addWeeklyObjective(str(fd, "title"), dateOf(fd, "weekStart", "Week") ?? weekStart());
    return ok("Objective added.");
  });
}

export async function setWeeklyObjectiveAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    plan.setWeeklyObjectiveDone(idOf(fd), bool(fd, "done"));
    return ok();
  });
}

export async function deleteWeeklyObjectiveAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    plan.deleteWeeklyObjective(idOf(fd));
    return ok("Objective removed.");
  });
}
