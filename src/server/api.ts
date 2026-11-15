import { ZodError } from "zod";
import { AppError } from "@/lib/errors";

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

/**
 * Reject requests that a web page on another site could make the browser send.
 * ForgeOps has no login (it is a single-user local app), so this is what stops
 * a malicious page from writing to it. Command-line clients send no Origin and
 * are allowed.
 */
export function assertSameOrigin(request: Request): void {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") throw new AppError("Cross-site requests are not allowed.", 403);
  const origin = request.headers.get("origin");
  if (origin) {
    const host = request.headers.get("host");
    let originHost = "";
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new AppError("Invalid Origin header.", 403);
    }
    if (originHost !== host) throw new AppError("Cross-site requests are not allowed.", 403);
  }
}

type Handler<C> = (request: Request, context: C) => Response | Promise<Response>;

/** Wrap a route handler: guard writes, and turn errors into honest JSON responses. */
export function route<C>(handler: Handler<C>): Handler<C> {
  return async (request, context) => {
    try {
      if (request.method !== "GET" && request.method !== "HEAD") assertSameOrigin(request);
      return await handler(request, context);
    } catch (e) {
      if (e instanceof ZodError) return json({ error: e.issues.map((i) => i.message).join(" ") }, 400);
      if (e instanceof AppError) return json({ error: e.message }, e.status);
      if (e instanceof SyntaxError) return json({ error: "The request body is not valid JSON." }, 400);
      console.error("[api]", e);
      return json({ error: "Unexpected server error." }, 500);
    }
  };
}

export function parseId(value: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new AppError("Invalid id.", 400);
  return n;
}
