import { and, eq } from "drizzle-orm";
import { getDb, type DB } from "@/db/client";
import { careerGoals, certifications, compensationRecords, meta, profile, type CertStatus } from "@/db/schema";
import { isValidDate, nowIso, today } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { SETUP_KEY } from "@/lib/setup";
import { logActivity } from "./activity";

/**
 * The welcome step. A new install starts knowing nothing about its user: no
 * certifications passed, no salary, no goals. The first screen asks, and
 * nothing is assumed.
 */

export function isSetupDone(db: DB = getDb()): boolean {
  return Boolean(db.select().from(meta).where(eq(meta.key, SETUP_KEY)).get());
}

/** What the welcome form may set for each certification. */
export const SETUP_CERT_STATUSES = ["planned", "preparing", "passed"] as const satisfies readonly CertStatus[];

export type SetupInput = {
  name: string;
  currentRole: string;
  targetRole: string;
  weeklyStudyHours: number;
  certs: { id: number; status: (typeof SETUP_CERT_STATUSES)[number]; passedDate: string | null }[];
  targetLpa: number | null;
  targetDate: string | null;
};

export function completeSetup(input: SetupInput, db: DB = getDb()): void {
  const name = input.name.trim().slice(0, 120);
  const currentRole = input.currentRole.trim().slice(0, 120);
  const targetRole = input.targetRole.trim().slice(0, 120);
  if (!(input.weeklyStudyHours >= 0 && input.weeklyStudyHours <= 100)) throw new AppError("Study hours a week must be between 0 and 100.");
  if (input.targetLpa != null && !(input.targetLpa > 0 && input.targetLpa <= 1000)) throw new AppError("Target salary must be a positive number of LPA.");
  if (input.targetDate && !isValidDate(input.targetDate)) throw new AppError("Target date must be a date.");

  const known = new Map(db.select().from(certifications).all().map((c) => [c.id, c]));
  for (const c of input.certs) {
    const cert = known.get(c.id);
    if (!cert) throw new AppError("Unknown certification.");
    if (!SETUP_CERT_STATUSES.includes(c.status)) throw new AppError("Unknown certification status.");
    // Passed is a fact, so it needs the date, as everywhere else in ForgeOps.
    if (c.status === "passed" && !c.passedDate) throw new AppError(`Enter the date you passed ${cert.code}, or choose “Not yet”.`);
    if (c.passedDate && !isValidDate(c.passedDate)) throw new AppError(`The date for ${cert.code} is not a valid date.`);
    if (c.passedDate && c.passedDate > today()) throw new AppError(`The date you passed ${cert.code} cannot be in the future.`);
  }

  const now = nowIso();
  db.transaction((tx) => {
    tx.update(profile).set({ name, currentRole, targetRole, weeklyStudyHours: input.weeklyStudyHours, updatedAt: now }).where(eq(profile.id, 1)).run();

    for (const c of input.certs) {
      const cert = known.get(c.id)!;
      const passedDate = c.status === "passed" ? c.passedDate : null;
      if (cert.status === c.status && cert.passedDate === passedDate) continue;
      tx.update(certifications).set({ status: c.status, passedDate }).where(eq(certifications.id, c.id)).run();
      logActivity(tx, { type: "certification", summary: `${cert.code}: ${cert.status} → ${c.status}`, refType: "certification", refId: c.id });
    }

    if (targetRole) {
      const title = input.targetLpa ? `${targetRole} offer at ₹${input.targetLpa}+ LPA` : `${targetRole} offer`;
      const have = tx.select().from(careerGoals).where(and(eq(careerGoals.area, "role"), eq(careerGoals.title, title))).get();
      if (!have) {
        tx.insert(careerGoals)
          .values({ kind: "goal", area: "role", title, notes: "Set in the welcome step.", targetDate: input.targetDate || null, position: 0, createdAt: now })
          .run();
      }
    }
    if (input.targetLpa) {
      tx.insert(compensationRecords).values({ kind: "target", effectiveDate: today(), label: "Target", fixedLpa: input.targetLpa, createdAt: now }).run();
    }

    markDone(tx, "completed");
  });
}

/** “Skip for now”: everything stays blank and can be filled in later in Settings. */
export function skipSetup(db: DB = getDb()): void {
  markDone(db, "skipped");
}

function markDone(db: Pick<DB, "insert">, value: string) {
  db.insert(meta).values({ key: SETUP_KEY, value }).onConflictDoUpdate({ target: meta.key, set: { value } }).run();
}
