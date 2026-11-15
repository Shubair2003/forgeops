"use server";

import type { ActionResult } from "@/lib/action";
import { APPLICATION_STATUSES, COMPANY_TYPES, GOAL_STATUSES } from "@/db/schema";
import { today } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { APPLICATION_STATUS_LABEL } from "@/lib/labels";
import * as career from "@/server/services/career";
import { attempt, bool, dateOf, fail, idOf, num, ok, oneOf, optionalId, str, urlOf } from "./helpers";

type State = ActionResult | null;

function applicationFrom(fd: FormData): career.ApplicationInput {
  return {
    company: str(fd, "company"),
    role: str(fd, "role"),
    status: str(fd, "status") as career.ApplicationInput["status"],
    location: str(fd, "location"),
    workMode: str(fd, "workMode") as career.ApplicationInput["workMode"],
    source: str(fd, "source"),
    url: str(fd, "url"),
    salaryListed: str(fd, "salaryListed"),
    expectedCtcLpa: num(fd, "expectedCtcLpa", "Expected CTC"),
    offeredFixedLpa: num(fd, "offeredFixedLpa", "Offered fixed pay"),
    offeredVariableLpa: num(fd, "offeredVariableLpa", "Offered variable pay"),
    fit: num(fd, "fit", "Fit"),
    tier: str(fd, "tier"),
    dateApplied: dateOf(fd, "dateApplied", "Date applied"),
    nextStep: str(fd, "nextStep"),
    nextActionDate: dateOf(fd, "nextActionDate", "Next action date"),
    notes: str(fd, "notes"),
    resumeVersionId: optionalId(fd, "resumeVersionId"),
  };
}

export async function createApplicationAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const app = career.createApplication(applicationFrom(fd));
    const jd = String(fd.get("jobDescription") ?? "").trim();
    if (jd) career.saveJobDescription(app.id, jd);
    return ok("Application saved.", { redirectTo: `/career/applications/${app.id}` });
  });
}

export async function updateApplicationAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.updateApplication(idOf(fd), applicationFrom(fd));
    return ok("Application updated.");
  });
}

export async function setApplicationStatusAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const status = oneOf(fd, "status", APPLICATION_STATUSES, "Status");
    career.setApplicationStatus(idOf(fd), status);
    return ok(`Moved to ${APPLICATION_STATUS_LABEL[status]}.`);
  });
}

export async function deleteApplicationAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.deleteApplication(idOf(fd));
    return ok("Application deleted.", { redirectTo: "/career/applications" });
  });
}

export async function saveJobDescriptionAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const r = career.saveJobDescription(idOf(fd, "applicationId"), String(fd.get("rawText") ?? ""));
    return ok(r.extracted.length ? `Job description saved. ${r.extracted.length} skills recognised.` : "Job description saved, but no known skills were recognised in it.");
  });
}

/** Called directly by the standalone analyser. Nothing is stored. */
export async function analyseJobTextAction(text: string): Promise<{ ok: true; analysis: ReturnType<typeof career.analyseJobText>; bullets: ReturnType<typeof career.suggestBullets> } | { ok: false; error: string }> {
  try {
    const analysis = career.analyseJobText(text);
    return { ok: true, analysis, bullets: career.suggestBullets(analysis.extracted.map((s) => s.key)) };
  } catch (e) {
    const f = fail(e);
    return { ok: false, error: f.ok ? "Unexpected error." : f.error };
  }
}

export async function addStageAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.addStage(idOf(fd, "applicationId"), { name: str(fd, "name"), scheduledAt: dateOf(fd, "scheduledAt", "Interview date"), notes: str(fd, "notes") });
    return ok("Interview stage added.");
  });
}

export async function updateStageAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.updateStage(idOf(fd), {
      status: oneOf(fd, "status", ["scheduled", "completed", "cancelled"] as const, "Status"),
      outcome: oneOf(fd, "outcome", ["pending", "passed", "failed"] as const, "Outcome"),
      notes: str(fd, "notes"),
      questionsAsked: str(fd, "questionsAsked"),
      scheduledAt: dateOf(fd, "scheduledAt", "Interview date"),
    });
    return ok("Interview stage updated.");
  });
}

export async function deleteStageAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.deleteStage(idOf(fd));
    return ok("Interview stage deleted.");
  });
}

export async function importApplicationsAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const file = fd.get("file");
    let text = String(fd.get("csv") ?? "");
    if (file instanceof File && file.size > 0) {
      if (file.size > 900_000) throw new AppError("That file is larger than 900 KB. Split it, or use `npm run import:tracker -- <file>` from a terminal.");
      text = await file.text();
    }
    if (!text.trim()) throw new AppError("Choose a CSV file or paste CSV text.");
    const r = career.importApplicationsCsv(text);
    const skipped = r.skipped.length ? ` ${r.skipped.length} skipped (first: line ${r.skipped[0].line}, ${r.skipped[0].reason}).` : "";
    return ok(`Import finished: ${r.created} added, ${r.updated} updated, ${r.unchanged} unchanged.${skipped}`);
  });
}

/* --------------------------------- companies ------------------------------- */

function companyFrom(fd: FormData) {
  return { name: str(fd, "name"), type: oneOf(fd, "type", COMPANY_TYPES, "Company type"), website: urlOf(fd, "website", "Website"), location: str(fd, "location"), notes: str(fd, "notes") };
}

export async function createCompanyAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.createCompany(companyFrom(fd));
    return ok("Company added.");
  });
}

export async function updateCompanyAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.updateCompany(idOf(fd), companyFrom(fd));
    return ok("Company updated.");
  });
}

export async function deleteCompanyAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.deleteCompany(idOf(fd));
    return ok("Company deleted.");
  });
}

/* ---------------------------------- resume --------------------------------- */

export async function addResumeVersionAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.addResumeVersion({ label: str(fd, "label"), targetRole: str(fd, "targetRole"), fileUrl: str(fd, "fileUrl"), notes: str(fd, "notes"), isCurrent: bool(fd, "isCurrent") });
    return ok("Resume version recorded.");
  });
}

export async function setCurrentResumeAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.setCurrentResume(idOf(fd));
    return ok("Marked as the current resume.");
  });
}

export async function deleteResumeVersionAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.deleteResumeVersion(idOf(fd));
    return ok("Resume version deleted.");
  });
}

export async function saveBulletAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const sourceId = optionalId(fd, "sourceId");
    career.saveBullet({ text: str(fd, "text"), sourceType: sourceId ? "project" : "manual", sourceId, tags: str(fd, "tags").split(",").map((t) => t.trim()).filter(Boolean) });
    return ok("Bullet saved to your bank.");
  });
}

export async function deleteBulletAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.deleteBullet(idOf(fd));
    return ok("Bullet deleted.");
  });
}

/* --------------------------- goals and compensation ------------------------ */

export async function addGoalAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.addGoal({ kind: oneOf(fd, "kind", ["goal", "milestone"] as const, "Type"), area: str(fd, "area"), title: str(fd, "title"), notes: str(fd, "notes"), targetDate: dateOf(fd, "targetDate", "Target date") });
    return ok("Added.");
  });
}

export async function updateGoalAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const status = oneOf(fd, "status", GOAL_STATUSES, "Status");
    career.updateGoal(idOf(fd), { status, targetDate: dateOf(fd, "targetDate", "Target date"), achievedDate: dateOf(fd, "achievedDate", "Achieved date"), notes: str(fd, "notes") });
    return ok(status === "achieved" ? "Marked as achieved." : "Saved.");
  });
}

export async function deleteGoalAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.deleteGoal(idOf(fd));
    return ok("Deleted.");
  });
}

export async function addCompensationAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.addCompensationRecord({
      kind: oneOf(fd, "kind", ["current", "target", "expectation"] as const, "Type"),
      effectiveDate: dateOf(fd, "effectiveDate", "Effective date") ?? today(),
      label: str(fd, "label"),
      fixedLpa: num(fd, "fixedLpa", "Fixed pay") ?? 0,
      variableLpa: num(fd, "variableLpa", "Variable pay") ?? 0,
      notes: str(fd, "notes"),
    });
    return ok("Compensation record added.");
  });
}

export async function deleteCompensationAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    career.deleteCompensationRecord(idOf(fd));
    return ok("Record deleted.");
  });
}
