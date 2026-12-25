import type { Document } from "yaml";

/**
 * Safe conversions for parsed YAML.
 *
 * A "billion laughs" file uses aliases to expand a few lines into millions of
 * values. The yaml library refuses past a limit by throwing; these helpers turn
 * that into a normal result instead of an error page.
 */
export const BOMB_MESSAGE = "The file uses so many aliases (*name) that expanding it would use huge amounts of memory. This is how a “YAML bomb” works, so it was not expanded.";

export function isAliasBomb(e: unknown): boolean {
  return e instanceof Error && /alias count|resource exhaustion/i.test(e.message);
}

/** toJS(), or null when the document is an alias bomb. Other errors are rethrown. */
export function safeToJS(doc: Document): { value: unknown } | null {
  try {
    return { value: doc.toJS({ maxAliasCount: 100 }) };
  } catch (e) {
    if (isAliasBomb(e)) return null;
    throw e;
  }
}

/**
 * JSON.stringify that keeps big whole numbers exact. Parse with intAsBigInt so
 * an ID such as 1234567890123456789 stays a BigInt, and it is written back as
 * the same digits instead of being rounded to 1234567890123456800.
 */
export function stringifyExact(value: unknown, indent = 2): string {
  const marker = "\u0000bigint:";
  return JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? `${marker}${v}` : v), indent).replace(/"\\u0000bigint:(-?\d+)"/g, "$1");
}
