import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DB } from "@/db/client";
import { evidence, labAttempts, projectMilestones, projectRequirements, projects, skills } from "@/db/schema";
import { nowIso } from "@/lib/dates";
import { AppError, notFound } from "@/lib/errors";
import { isHttpUrl } from "@/lib/utils";
import { uploadsDir } from "@/server/paths";

export type Evidence = typeof evidence.$inferSelect;

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/** Extension → content type. Anything else is rejected. */
export const UPLOAD_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".log": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".json": "application/json",
  ".yaml": "text/plain; charset=utf-8",
  ".yml": "text/plain; charset=utf-8",
  ".tf": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
};

const owner = {
  labAttemptId: z.number().int().positive().nullable().optional(),
  projectId: z.number().int().positive().nullable().optional(),
  milestoneId: z.number().int().positive().nullable().optional(),
  requirementId: z.number().int().positive().nullable().optional(),
  skillId: z.number().int().positive().nullable().optional(),
};

export const evidenceInput = z.object({
  kind: z.enum(["link", "note"]),
  title: z.string().trim().min(2, "Give the evidence a short title.").max(160),
  url: z.string().trim().max(1000).default(""),
  note: z.string().trim().max(5000).default(""),
  ...owner,
});
export type EvidenceInput = z.input<typeof evidenceInput>;

type Owner = { labAttemptId?: number | null; projectId?: number | null; milestoneId?: number | null; requirementId?: number | null; skillId?: number | null };

/** Check the owner exists and fill in the project for milestone or requirement evidence. */
function resolveOwner(o: Owner, db: DB): Required<Owner> {
  let projectId = o.projectId ?? null;
  if (o.requirementId) {
    const req = db.select().from(projectRequirements).where(eq(projectRequirements.id, o.requirementId)).get();
    if (!req) throw notFound("Requirement");
    projectId = req.projectId;
  }
  if (o.milestoneId) {
    const ms = db.select().from(projectMilestones).where(eq(projectMilestones.id, o.milestoneId)).get();
    if (!ms) throw notFound("Milestone");
    projectId = ms.projectId;
  }
  if (projectId && !db.select().from(projects).where(eq(projects.id, projectId)).get()) throw notFound("Project");
  if (o.labAttemptId && !db.select().from(labAttempts).where(eq(labAttempts.id, o.labAttemptId)).get()) throw notFound("Lab attempt");
  if (o.skillId && !db.select().from(skills).where(eq(skills.id, o.skillId)).get()) throw notFound("Skill");
  const resolved = { labAttemptId: o.labAttemptId ?? null, projectId, milestoneId: o.milestoneId ?? null, requirementId: o.requirementId ?? null, skillId: o.skillId ?? null };
  if (!resolved.labAttemptId && !resolved.projectId && !resolved.skillId) throw new AppError("Evidence must be attached to a lab attempt, a project or a skill.");
  return resolved;
}

export function addEvidence(input: EvidenceInput, db: DB = getDb()): Evidence {
  const data = evidenceInput.parse(input);
  if (data.kind === "link" && !isHttpUrl(data.url)) throw new AppError("Link evidence needs a full http(s) URL, for example a repository, pull request or pipeline run.");
  if (data.kind === "note" && data.note.length < 10) throw new AppError("Note evidence needs at least 10 characters describing what you did and how you know it worked.");
  const o = resolveOwner(data, db);
  return db
    .insert(evidence)
    .values({ kind: data.kind, title: data.title, url: data.kind === "link" ? data.url : "", note: data.note, ...o, createdAt: nowIso() })
    .returning()
    .get();
}

/** Store an uploaded file under data/uploads with a generated name and record it as evidence. */
export async function addFileEvidence(file: File, title: string, o: Owner, db: DB = getDb()): Promise<Evidence> {
  const ext = path.extname(file.name).toLowerCase();
  const mime = UPLOAD_TYPES[ext];
  if (!mime) throw new AppError(`Files of type “${ext || "unknown"}” are not accepted. Allowed: ${Object.keys(UPLOAD_TYPES).join(", ")}.`);
  if (file.size === 0) throw new AppError("That file is empty.");
  if (file.size > MAX_UPLOAD_BYTES) throw new AppError("Files are limited to 10 MB. Link to larger files instead.");
  const resolved = resolveOwner(o, db);
  const fileName = `${randomUUID()}${ext}`;
  fs.writeFileSync(path.join(uploadsDir(), fileName), Buffer.from(await file.arrayBuffer()), { mode: 0o600 });
  try {
    return db
      .insert(evidence)
      .values({ kind: "file", title: title.trim() || file.name, fileName, mime, note: file.name, ...resolved, createdAt: nowIso() })
      .returning()
      .get();
  } catch (e) {
    fs.rmSync(path.join(uploadsDir(), fileName), { force: true });
    throw e;
  }
}

export function getEvidence(id: number, db: DB = getDb()): Evidence | undefined {
  return db.select().from(evidence).where(eq(evidence.id, id)).get();
}

/** Absolute path of an uploaded evidence file, or null. The stored name is validated to stay inside uploads. */
export function evidenceFilePath(row: Evidence): string | null {
  if (row.kind !== "file" || !row.fileName || !/^[a-f0-9-]{36}\.[a-z0-9]+$/.test(row.fileName)) return null;
  const full = path.join(uploadsDir(), row.fileName);
  return fs.existsSync(full) ? full : null;
}

export function deleteEvidence(id: number, db: DB = getDb()): void {
  const row = getEvidence(id, db);
  if (!row) throw notFound("Evidence");
  db.delete(evidence).where(eq(evidence.id, id)).run();
  const file = evidenceFilePath(row);
  if (file) fs.rmSync(file, { force: true });
}

export function evidenceForAttempt(labAttemptId: number, db: DB = getDb()): Evidence[] {
  return db.select().from(evidence).where(eq(evidence.labAttemptId, labAttemptId)).orderBy(desc(evidence.id)).all();
}

export function evidenceForProject(projectId: number, db: DB = getDb()): Evidence[] {
  return db.select().from(evidence).where(eq(evidence.projectId, projectId)).orderBy(desc(evidence.id)).all();
}
