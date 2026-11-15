import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DB } from "@/db/client";
import { profile } from "@/db/schema";
import { isValidDate, nowIso } from "@/lib/dates";

export type Profile = typeof profile.$inferSelect;

export function getProfile(db: DB = getDb()): Profile {
  const row = db.select().from(profile).where(eq(profile.id, 1)).get();
  if (!row) throw new Error("Profile row is missing. Run `npm run db:seed`.");
  return row;
}

export const profileInput = z.object({
  name: z.string().trim().max(120),
  currentRole: z.string().trim().max(120),
  employer: z.string().trim().max(120),
  targetRole: z.string().trim().max(120),
  location: z.string().trim().max(120),
  primaryCloud: z.string().trim().min(1, "Primary cloud is required").max(40),
  secondaryClouds: z.array(z.string().trim().min(1).max(40)).max(6),
  careerStart: z.string().refine(isValidDate, "Career start must be a date (YYYY-MM-DD)").nullable(),
  weeklyStudyHours: z.number().min(0, "Study hours cannot be negative").max(100, "Study hours must be 100 or less"),
  noticePeriodDays: z.number().int().min(0).max(365).nullable(),
  longTermGoal: z.string().trim().max(1000),
  focusCategoryId: z.number().int().positive().nullable(),
});
export type ProfileInput = z.infer<typeof profileInput>;

export function updateProfile(input: ProfileInput, db: DB = getDb()): Profile {
  const data = profileInput.parse(input);
  db.update(profile)
    .set({ ...data, updatedAt: nowIso() })
    .where(eq(profile.id, 1))
    .run();
  return getProfile(db);
}
