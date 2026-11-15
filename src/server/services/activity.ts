import { desc, eq } from "drizzle-orm";
import { getDb, type DB } from "@/db/client";
import { activityLog } from "@/db/schema";
import { nowIso } from "@/lib/dates";

export type ActivityInput = {
  type: string;
  summary: string;
  skillId?: number | null;
  category?: string;
  refType?: string;
  refId?: number | null;
  minutes?: number | null;
};

/** Append one entry to the activity history. Accepts a transaction handle. */
export function logActivity(db: Pick<DB, "insert">, input: ActivityInput): void {
  db.insert(activityLog)
    .values({
      at: nowIso(),
      type: input.type,
      summary: input.summary,
      skillId: input.skillId ?? null,
      category: input.category ?? "",
      refType: input.refType ?? "",
      refId: input.refId ?? null,
      minutes: input.minutes ?? null,
    })
    .run();
}

export function recentActivity(limit = 20, db: DB = getDb()) {
  return db.select().from(activityLog).orderBy(desc(activityLog.at), desc(activityLog.id)).limit(limit).all();
}

export function skillActivity(skillId: number, limit = 30, db: DB = getDb()) {
  return db.select().from(activityLog).where(eq(activityLog.skillId, skillId)).orderBy(desc(activityLog.at), desc(activityLog.id)).limit(limit).all();
}
