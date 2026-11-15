"use server";

import type { ActionResult } from "@/lib/action";
import { getDb } from "@/db/client";
import { lines } from "@/lib/utils";
import { seedDatabase } from "@/seed/run";
import { backupDatabase, restoreBackup } from "@/server/services/data";
import { updateProfile } from "@/server/services/profile";
import { attempt, dateOf, num, ok, optionalId, str } from "./helpers";

type State = ActionResult | null;

export async function updateProfileAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    updateProfile({
      name: str(fd, "name"),
      currentRole: str(fd, "currentRole"),
      employer: str(fd, "employer"),
      targetRole: str(fd, "targetRole"),
      location: str(fd, "location"),
      primaryCloud: str(fd, "primaryCloud"),
      secondaryClouds: lines(str(fd, "secondaryClouds").replace(/,/g, "\n")),
      careerStart: dateOf(fd, "careerStart", "Career start"),
      weeklyStudyHours: num(fd, "weeklyStudyHours", "Weekly study hours") ?? 0,
      noticePeriodDays: num(fd, "noticePeriodDays", "Notice period"),
      longTermGoal: str(fd, "longTermGoal"),
      focusCategoryId: optionalId(fd, "focusCategoryId"),
    });
    return ok("Profile saved.");
  });
}

export async function backupAction(): Promise<ActionResult> {
  return attempt(async () => {
    const file = await backupDatabase("manual");
    return ok(`Backup written: data/backups/${file}`);
  });
}

export async function restoreBackupAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const r = await restoreBackup(str(fd, "file"));
    return ok(`Restored. The database as it was a moment ago is saved as data/backups/${r.safetyBackup}.`);
  });
}

export async function reseedAction(): Promise<ActionResult> {
  return attempt(() => {
    seedDatabase(getDb());
    return ok("Starter content refreshed. Your progress, notes and attempts were not changed.");
  });
}

export async function updateAiSettingsAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const { updateAiSettings } = await import("@/server/ai/service");
    const status = updateAiSettings({
      enabled: fd.get("enabled") === "on",
      provider: str(fd, "provider") as "anthropic",
      model: str(fd, "model"),
      baseUrl: str(fd, "baseUrl"),
      apiKey: str(fd, "apiKey") || undefined,
      clearKey: fd.get("clearKey") === "on",
    });
    if (!status.enabled) return ok("AI assistant is off. Nothing is sent to any provider.");
    return ok(status.problem ? `Saved, but the assistant is not ready: ${status.problem}` : `AI assistant is on (${status.providerLabel}).`);
  });
}
