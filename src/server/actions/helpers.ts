import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { ActionResult } from "@/lib/action";
import { isValidDate } from "@/lib/dates";
import { AppError } from "@/lib/errors";

/** Success result. Refreshes every page so derived numbers (scores, readiness, priorities) stay consistent. */
export function ok(message?: string, extra?: { redirectTo?: string; data?: Record<string, unknown> }): ActionResult {
  revalidatePath("/", "layout");
  return { ok: true, message, ...extra };
}

export function fail(error: unknown): ActionResult {
  if (error instanceof ZodError) return { ok: false, error: error.issues.map((i) => i.message).join(" ") };
  if (error instanceof AppError) return { ok: false, error: error.message };
  console.error("[action]", error);
  return { ok: false, error: "Unexpected error. Nothing was saved. Check the server log for details." };
}

export async function attempt(fn: () => ActionResult | Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await fn();
  } catch (e) {
    return fail(e);
  }
}

/* ----------------------------- FormData readers ---------------------------- */

export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function requiredStr(fd: FormData, key: string, label: string, max = 500): string {
  const v = str(fd, key);
  if (!v) throw new AppError(`${label} is required.`);
  if (v.length > max) throw new AppError(`${label} must be ${max} characters or fewer.`);
  return v;
}

export function num(fd: FormData, key: string, label: string): number | null {
  const v = str(fd, key);
  if (v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new AppError(`${label} must be a number.`);
  return n;
}

export function idOf(fd: FormData, key = "id"): number {
  const n = Number(fd.get(key));
  if (!Number.isInteger(n) || n <= 0) throw new AppError("That item could not be identified. Reload the page and try again.");
  return n;
}

export function optionalId(fd: FormData, key: string): number | null {
  const v = str(fd, key);
  if (v === "") return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new AppError("Invalid selection.");
  return n;
}

export function dateOf(fd: FormData, key: string, label: string): string | null {
  const v = str(fd, key);
  if (!v) return null;
  if (!isValidDate(v)) throw new AppError(`${label} must be a valid date.`);
  return v;
}

export function bool(fd: FormData, key: string): boolean {
  const v = fd.get(key);
  return v === "on" || v === "true" || v === "1";
}

export function oneOf<T extends string>(fd: FormData, key: string, allowed: readonly T[], label: string): T {
  const v = str(fd, key) as T;
  if (!allowed.includes(v)) throw new AppError(`${label} is not a valid choice.`);
  return v;
}

export function urlOf(fd: FormData, key: string, label: string): string {
  const v = str(fd, key);
  if (!v) return "";
  try {
    const u = new URL(v);
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("protocol");
  } catch {
    throw new AppError(`${label} must be a full http(s) URL.`);
  }
  return v;
}
