/**
 * Small Workbench tools: text in, text out, run in the window. Each tool is a
 * pure function, so it is tested directly and nothing is sent to the server.
 * Ported from the Fernbox tools site, where each one had worked answers.
 */

/** A problem with what the person typed: shown as a message, not an error page. */
export class ToolInputError extends Error {}

export function need(ok: unknown, message: string): asserts ok {
  if (!ok) throw new ToolInputError(message);
}

export type OptionDef =
  | { key: string; label: string; type: "text"; default: string; placeholder?: string }
  | { key: string; label: string; type: "textarea"; default: string }
  | { key: string; label: string; type: "number"; default: number; min?: number; max?: number; step?: number }
  | { key: string; label: string; type: "select"; default: string; choices: string[] }
  | { key: string; label: string; type: "checkbox"; default: boolean }
  | { key: string; label: string; type: "date"; default: "today" | string };

export type Opts = Record<string, string | number | boolean>;

export type SimpleTool = {
  /** "text": the person pastes something. "none": options only. */
  input: "text" | "none";
  inputLabel?: string;
  sample?: string;
  options?: OptionDef[];
  /** Kind of result, used for the download's file name when there is no filename. */
  output?: "text" | "yaml" | "json";
  /** Name the result is saved as. */
  filename?: string;
  /** Shown under the tool: limits and what to double-check. */
  note?: string;
  run: (input: string, opts: Opts) => string | Promise<string>;
};

export const MAX_INPUT = 200_000;

export function lines(s: string): string[] {
  return s.split(/\r?\n/);
}

/** ₹ with Indian digit grouping, no paise: 1234567 -> ₹12,34,567. */
export function rupees(n: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Math.round(n));
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/**
 * JSON.parse that keeps whole numbers past 2^53 exact, as BigInt. Uses the
 * reviver's access to the original text where the runtime offers it.
 */
export function parseJsonExact(text: string): unknown {
  try {
    return JSON.parse(text, function (this: unknown, _key: string, value: unknown, context?: { source?: string }) {
      if (typeof value === "number" && !Number.isSafeInteger(value) && context?.source && /^-?\d+$/.test(context.source)) return BigInt(context.source);
      return value;
    } as (key: string, value: unknown) => unknown);
  } catch (e) {
    const m = /position (\d+)/.exec((e as Error).message);
    const line = m ? text.slice(0, Number(m[1])).split("\n").length : null;
    throw new ToolInputError(`That isn't valid JSON${line ? ` (around line ${line})` : ""}. ${(e as Error).message.replace(/^JSON\.parse: /, "").split("\n")[0]}`);
  }
}

/** KEY=value lines, as in a .env file. Comments and blank lines are skipped. */
export function envParse(s: string): Record<string, string> {
  const out: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const l of lines(s)) {
    const m = /^\s*(?:export\s+)?([\w.-]+)\s*=\s*(.*)$/.exec(l);
    if (!m || l.trim().startsWith("#")) continue;
    let v = m[2].trim();
    const q = /^(["'`])([\s\S]*?)\1\s*(#.*)?$/.exec(v);
    v = q ? (q[1] === '"' ? q[2].replace(/\\n/g, "\n") : q[2]) : v.replace(/\s+#.*$/, "");
    out[m[1]] = v;
  }
  return out;
}

/** Split a shell command into words the way a POSIX shell would (quotes, escapes, line continuations). */
export function shellWords(s: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote = "";
  let started = false;
  s = s.replace(/\\\r?\n/g, " ");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote) quote = "";
      else if (c === "\\" && quote === '"' && /["\\$`]/.test(s[i + 1] ?? "")) cur += s[++i];
      else cur += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      started = true;
    } else if (c === "\\") {
      cur += s[++i] ?? "";
      started = true;
    } else if (/\s/.test(c)) {
      if (started || cur) out.push(cur);
      cur = "";
      started = false;
    } else cur += c;
  }
  need(!quote, "A quote is never closed.");
  if (started || cur) out.push(cur);
  return out;
}

export function b64ToBytes(s: string): Uint8Array {
  const clean = s.trim().replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  need(/^[A-Za-z0-9+/]*={0,2}$/.test(clean), "That isn't Base64 text.");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  const bin = atob(padded);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function bytesToB64(b: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

export function strictUtf8(b: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(b);
}

export function hex(b: Uint8Array): string {
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
