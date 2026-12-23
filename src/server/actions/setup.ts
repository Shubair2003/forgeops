"use server";

import type { ActionResult } from "@/lib/action";
import { listCertifications } from "@/server/services/certifications";
import { completeSetup, SETUP_CERT_STATUSES, skipSetup } from "@/server/services/setup";
import { attempt, dateOf, num, ok, oneOf, str } from "./helpers";

type State = ActionResult | null;

export async function completeSetupAction(_: State, fd: FormData): Promise<ActionResult> {
  return attempt(() => {
    const certs = listCertifications().map((c) => ({
      id: c.id,
      status: oneOf(fd, `cert-${c.id}`, SETUP_CERT_STATUSES, c.code),
      passedDate: dateOf(fd, `cert-${c.id}-date`, `${c.code} date`),
    }));
    completeSetup({
      name: str(fd, "name"),
      currentRole: str(fd, "currentRole"),
      targetRole: str(fd, "targetRole"),
      weeklyStudyHours: num(fd, "weeklyStudyHours", "Study hours a week") ?? 0,
      certs,
      targetLpa: num(fd, "targetLpa", "Target salary"),
      targetDate: dateOf(fd, "targetDate", "Target date"),
    });
    return ok("All set. Your first skill is waiting on the Learning page.", { redirectTo: "/learning" });
  });
}

export async function skipSetupAction(): Promise<ActionResult> {
  return attempt(() => {
    skipSetup();
    return ok("Skipped. You can fill this in any time from Settings.", { redirectTo: "/" });
  });
}
