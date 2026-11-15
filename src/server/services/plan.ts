import { and, asc, desc, eq, lt } from "drizzle-orm";
import { getDb, type DB } from "@/db/client";
import { planItems, weeklyObjectives } from "@/db/schema";
import { isValidDate, nowIso, today, weekStart } from "@/lib/dates";
import { AppError, notFound } from "@/lib/errors";

export type PlanItem = typeof planItems.$inferSelect;
export type WeeklyObjective = typeof weeklyObjectives.$inferSelect;

export function getPlan(date: string = today(), db: DB = getDb()): PlanItem[] {
  return db.select().from(planItems).where(eq(planItems.date, date)).orderBy(asc(planItems.done), asc(planItems.position), asc(planItems.id)).all();
}

export type PlanItemInput = { date: string; title: string; kind?: string; reason?: string; href?: string; refKey?: string; minutes?: number | null; source?: "generated" | "manual" };

export function addPlanItem(input: PlanItemInput, db: DB = getDb()): PlanItem {
  if (!isValidDate(input.date)) throw new AppError("Plan date must be a valid date.");
  const title = input.title.trim();
  if (title.length < 3) throw new AppError("Describe the task in at least 3 characters.");
  if (title.length > 240) throw new AppError("Keep plan items under 240 characters.");
  if (input.minutes != null && (input.minutes < 1 || input.minutes > 600)) throw new AppError("Minutes must be between 1 and 600.");
  if (input.refKey) {
    const dup = db
      .select()
      .from(planItems)
      .where(and(eq(planItems.date, input.date), eq(planItems.refKey, input.refKey)))
      .get();
    if (dup) throw new AppError("That item is already on the plan for this day.");
  }
  const position = db.select({ id: planItems.id }).from(planItems).where(eq(planItems.date, input.date)).all().length;
  return db
    .insert(planItems)
    .values({ date: input.date, title, kind: input.kind ?? "custom", reason: input.reason ?? "", href: input.href ?? "", refKey: input.refKey ?? "", minutes: input.minutes ?? null, source: input.source ?? "manual", position })
    .returning()
    .get();
}

export function setPlanItemDone(id: number, done: boolean, db: DB = getDb()): void {
  if (!db.select().from(planItems).where(eq(planItems.id, id)).get()) throw notFound("Plan item");
  db.update(planItems)
    .set({ done, doneAt: done ? nowIso() : null })
    .where(eq(planItems.id, id))
    .run();
}

export function deletePlanItem(id: number, db: DB = getDb()): void {
  db.delete(planItems).where(eq(planItems.id, id)).run();
}

/** Copy unfinished items from the most recent earlier day that has any. Nothing is removed from that day. */
export function carryOver(to: string = today(), db: DB = getDb()): number {
  const previous = db
    .select()
    .from(planItems)
    .where(and(lt(planItems.date, to), eq(planItems.done, false)))
    .orderBy(desc(planItems.date))
    .all();
  if (!previous.length) return 0;
  const from = previous[0].date;
  const existing = getPlan(to, db);
  let copied = 0;
  for (const item of previous.filter((p) => p.date === from)) {
    if (existing.some((e) => (item.refKey ? e.refKey === item.refKey : e.title === item.title))) continue;
    addPlanItem({ date: to, title: item.title, kind: item.kind, reason: item.reason, href: item.href, refKey: item.refKey, minutes: item.minutes, source: item.source }, db);
    copied++;
  }
  return copied;
}

export function planHistory(days = 14, db: DB = getDb()) {
  const rows = db.select().from(planItems).orderBy(desc(planItems.date)).all();
  const dates = [...new Set(rows.map((r) => r.date))].slice(0, days);
  return dates.map((date) => {
    const items = rows.filter((r) => r.date === date);
    return { date, total: items.length, done: items.filter((i) => i.done).length };
  });
}

/* ----------------------------- weekly objectives --------------------------- */

export function getWeeklyObjectives(week: string = weekStart(), db: DB = getDb()): WeeklyObjective[] {
  return db.select().from(weeklyObjectives).where(eq(weeklyObjectives.weekStart, week)).orderBy(asc(weeklyObjectives.position), asc(weeklyObjectives.id)).all();
}

export function addWeeklyObjective(title: string, week: string = weekStart(), db: DB = getDb()): WeeklyObjective {
  const clean = title.trim();
  if (clean.length < 3) throw new AppError("Describe the objective in at least 3 characters.");
  const existing = getWeeklyObjectives(week, db);
  if (existing.length >= 7) throw new AppError("Seven objectives is the limit for one week. A shorter list is more likely to get done.");
  return db.insert(weeklyObjectives).values({ weekStart: week, title: clean, position: existing.length }).returning().get();
}

export function setWeeklyObjectiveDone(id: number, done: boolean, db: DB = getDb()): void {
  if (!db.select().from(weeklyObjectives).where(eq(weeklyObjectives.id, id)).get()) throw notFound("Objective");
  db.update(weeklyObjectives)
    .set({ done, doneAt: done ? nowIso() : null })
    .where(eq(weeklyObjectives.id, id))
    .run();
}

export function deleteWeeklyObjective(id: number, db: DB = getDb()): void {
  db.delete(weeklyObjectives).where(eq(weeklyObjectives.id, id)).run();
}
