import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { eq, getTableName } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { closeDb, getDb, type DB } from "@/db/client";
import * as s from "@/db/schema";
import { nowIso } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { backupsDir, dbPath } from "@/server/paths";

export const EXPORT_FORMAT = "forgeops-export";
export const EXPORT_VERSION = 1;

/** Every table, parents before children, so rows can be inserted in this order. */
const TABLES: SQLiteTable[] = [
  s.profile,
  s.aiSettings,
  s.roadmaps,
  s.categories,
  s.skills,
  s.skillPrerequisites,
  s.skillCriteria,
  s.resources,
  s.learningMilestones,
  s.certifications,
  s.certDomains,
  s.certDomainSkills,
  s.labs,
  s.labSkills,
  s.labPrerequisites,
  s.labAttempts,
  s.projects,
  s.projectRequirements,
  s.projectMilestones,
  s.milestoneLabs,
  s.tasks,
  s.taskDependencies,
  s.evidence,
  s.questions,
  s.questionProgress,
  s.assessmentAttempts,
  s.assessmentAnswers,
  s.weakAreas,
  s.companies,
  s.resumeVersions,
  s.applications,
  s.jobDescriptions,
  s.interviewStages,
  s.resumeBullets,
  s.careerGoals,
  s.compensationRecords,
  s.planItems,
  s.weeklyObjectives,
  s.activityLog,
  s.progressSnapshots,
  s.meta,
];
const TABLE_NAMES = TABLES.map((t) => getTableName(t));

export type ExportPayload = { format: string; version: number; exportedAt: string; counts: Record<string, number>; tables: Record<string, Record<string, unknown>[]> };

/** Everything in the database as JSON. The stored AI key is never included. */
export function exportAll(db: DB = getDb()): ExportPayload {
  const tables: ExportPayload["tables"] = {};
  const counts: Record<string, number> = {};
  for (const table of TABLES) {
    const name = getTableName(table);
    let rows = db.select().from(table).all() as Record<string, unknown>[];
    if (name === "ai_settings") rows = rows.map((r) => ({ ...r, apiKeyEnc: null }));
    tables[name] = rows;
    counts[name] = rows.length;
  }
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: nowIso(), counts, tables };
}

export function validateExport(payload: unknown): ExportPayload {
  if (!payload || typeof payload !== "object") throw new AppError("That file is not a ForgeOps export.");
  const p = payload as Partial<ExportPayload>;
  if (p.format !== EXPORT_FORMAT) throw new AppError("That file is not a ForgeOps export (the format marker is missing).");
  if (p.version !== EXPORT_VERSION) throw new AppError(`This export is version ${String(p.version)}, but this app reads version ${EXPORT_VERSION}.`);
  if (!p.tables || typeof p.tables !== "object") throw new AppError("The export has no tables section.");
  for (const [name, rows] of Object.entries(p.tables)) {
    if (!TABLE_NAMES.includes(name)) throw new AppError(`The export contains an unknown table “${name}”.`);
    if (!Array.isArray(rows)) throw new AppError(`Table “${name}” in the export is not a list.`);
  }
  const profileRows = p.tables.profile;
  if (!Array.isArray(profileRows) || profileRows.length !== 1) throw new AppError("The export must contain exactly one profile row.");
  return p as ExportPayload;
}

/**
 * Replace the whole database with an export. A backup file is written first,
 * and the replacement runs in one transaction: if any row is rejected the
 * database is left exactly as it was.
 */
export async function importAll(payload: unknown, db: DB = getDb()): Promise<{ backupFile: string; counts: Record<string, number> }> {
  const data = validateExport(payload);
  const backupFile = await backupDatabase("pre-import", db);
  const currentKey = db.select().from(s.aiSettings).where(eq(s.aiSettings.id, 1)).get()?.apiKeyEnc ?? null;
  const counts: Record<string, number> = {};
  const sqlite = db.$client;
  try {
    sqlite.pragma("foreign_keys = OFF");
    db.transaction((tx) => {
      for (const table of [...TABLES].reverse()) tx.delete(table).run();
      for (const table of TABLES) {
        const name = getTableName(table);
        let rows = data.tables[name] ?? [];
        // The API key is never exported, so keep the one already stored on this machine.
        if (name === "ai_settings") rows = rows.map((r) => ({ ...r, apiKeyEnc: currentKey }));
        counts[name] = rows.length;
        for (let i = 0; i < rows.length; i += 100) {
          tx.insert(table)
            .values(rows.slice(i, i + 100) as never)
            .run();
        }
      }
      const broken = sqlite.pragma("foreign_key_check") as unknown[];
      if (broken.length) throw new AppError(`The export is internally inconsistent (${broken.length} rows point at records that are not in the file). Nothing was imported.`);
    });
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(`The import was rejected and nothing was changed: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    sqlite.pragma("foreign_keys = ON");
  }
  return { backupFile, counts };
}

function stamp(): string {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "").replace("T", "-");
}

/** Write a consistent snapshot of the database into data/backups. Keeps the 30 most recent. */
export async function backupDatabase(label = "manual", db: DB = getDb()): Promise<string> {
  const safe = label.replace(/[^a-z0-9-]/gi, "").slice(0, 24) || "manual";
  const file = path.join(backupsDir(), `forgeops-${stamp()}-${safe}.db`);
  await db.$client.backup(file);
  const all = listBackups();
  for (const old of all.slice(30)) fs.rmSync(path.join(backupsDir(), old.file), { force: true });
  return path.basename(file);
}

export function listBackups(): { file: string; size: number; createdAt: string }[] {
  return fs
    .readdirSync(backupsDir())
    .filter((f) => /^forgeops-[\w-]+\.db$/.test(f))
    .map((file) => {
      const st = fs.statSync(path.join(backupsDir(), file));
      return { file, size: st.size, createdAt: st.mtime.toISOString() };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function backupPath(file: string): string {
  if (!/^forgeops-[\w-]+\.db$/.test(file)) throw new AppError("Unknown backup file.");
  const full = path.join(backupsDir(), file);
  if (!fs.existsSync(full)) throw new AppError("That backup file no longer exists.");
  return full;
}

/** Check that a file is a ForgeOps database before it is allowed to replace the live one. */
export function inspectDatabaseFile(file: string): { skills: number; applications: number; questions: number } {
  let probe: Database.Database | undefined;
  try {
    probe = new Database(file, { readonly: true, fileMustExist: true });
    const count = (table: string) => (probe!.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    if (count("profile") !== 1) throw new Error("no profile row");
    return { skills: count("skills"), applications: count("applications"), questions: count("questions") };
  } catch (e) {
    throw new AppError(`That file is not a usable ForgeOps database (${e instanceof Error ? e.message : "unreadable"}).`);
  } finally {
    probe?.close();
  }
}

/** Restore a backup over the live database. The current database is backed up first. */
export async function restoreBackup(file: string): Promise<{ safetyBackup: string }> {
  const source = backupPath(file);
  inspectDatabaseFile(source);
  const safetyBackup = await backupDatabase("pre-restore");
  const target = dbPath();
  closeDb();
  for (const suffix of ["-wal", "-shm"]) fs.rmSync(target + suffix, { force: true });
  fs.copyFileSync(source, target);
  getDb(); // reopen, applying any migrations newer than the backup
  return { safetyBackup };
}

export function databaseInfo(db: DB = getDb()) {
  const file = dbPath();
  const size = fs.existsSync(file) ? fs.statSync(file).size : 0;
  const counts = Object.fromEntries(TABLES.map((t) => [getTableName(t), (db.select().from(t).all() as unknown[]).length]));
  return { file, size, counts };
}
